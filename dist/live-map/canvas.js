// The Live map on a plain canvas: for a browser without WebGL (switched off, or an old graphics driver) and for the small
// VisitorPulse globe on home pages, where a one megabyte map library would be waste. Same bundled outlines, same pins, bubbles
// and gestures as engine.ts, in Web Mercator (512 px world at zoom 0, as MapLibre) or as a globe seen from far away.
import { DETAIL_ZOOM, FRAME_MAX_ZOOM, MAX_ZOOM, STREETS } from "./config.js";
import { cardLift, clusterIn, globeZoom, groupPins, radiusAt, reducedMotion, REACH } from "./engine.js";
import { mx, my, spiderOffsets, splitZoom, spread } from "./model.js";
import { pinColour } from "./palette.js";
const unmx = (x) => x * 360 - 180;
const unmy = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
const rad = Math.PI / 180;
const clampLat = (v) => Math.max(-85, Math.min(85, v));
function shapes(f) {
    return f.features.map(({ properties, geometry: g }) => {
        const c = g.coordinates;
        const parts = g.type === 'LineString' ? [c] : g.type === 'MultiLineString' || g.type === 'Polygon' ? c : g.type === 'MultiPolygon' ? c.flat() : [];
        return { props: properties, at: g.type === 'Point' ? c : [0, 0], parts: parts.map((p) => {
                const m = p.map(([lng, lat]) => [mx(lng), my(clampLat(lat))]);
                const xs = m.map((q) => q[0]), ys = m.map((q) => q[1]);
                return { m, r: p.map(([lng, lat]) => [lng * rad, lat * rad]), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
            }) };
    });
}
export class CanvasMap {
    base = document.createElement('canvas');
    top = document.createElement('canvas');
    data = null;
    cam = { x: 0.5, y: 0.5, z: 1 };
    globe = { lng: 0, lat: 20, zoom: 1 };
    mode = 'home';
    pins = [];
    seen = null;
    fresh = new Map();
    heat = false;
    held = false;
    bubbles = [];
    lone = [];
    spider = null;
    hits = [];
    raf = 0;
    stale = true;
    last = 0;
    flight = null;
    dead = false;
    awake = true;
    /** a hand moves the map: the last picture moves along (drawing it afresh is the slow part) and is drawn sharp when the hand rests */
    moving = false;
    rest;
    drawn = null;
    watch = [];
    box;
    ev;
    o;
    constructor(box, ev, o) { this.box = box; this.ev = ev; this.o = o; }
    async start() {
        if (!this.top.getContext('2d'))
            return false;
        const f = this.o.files, get = async (u) => { const r = await fetch(u); if (!r.ok)
            throw new Error(`${u}: ${r.status}`); return shapes((await r.json())); };
        try {
            const near = this.o.detail && !this.o.lite;
            const [lite, world, basemap, regions, highways] = await Promise.all([get(f.worldLite), this.o.lite ? [] : get(f.world), near ? get(f.basemap) : [], near ? get(f.regions) : [], near ? get(f.highways) : []]);
            this.data = { lite, world: world, regions: regions, highways: highways, water: basemap.filter((s) => s.props.k === 'water'), cities: basemap.filter((s) => s.props.k === 'city') };
        }
        catch (e) {
            this.box.dataset.error = String(e instanceof Error ? e.message : e).slice(0, 200);
            return false;
        }
        if (this.dead)
            return false;
        for (const c of [this.base, this.top]) {
            c.className = 'lm-canvas';
            c.setAttribute('aria-hidden', 'true');
            this.box.append(c);
        }
        this.box.dataset.tiles = 'canvas';
        this.wire();
        if (typeof ResizeObserver !== 'undefined') {
            const r = new ResizeObserver(() => { if (!this.held)
                this.frame(0); this.touch(); });
            r.observe(this.box);
            this.watch.push(r);
        }
        if (typeof IntersectionObserver !== 'undefined') {
            const i = new IntersectionObserver((es) => { this.awake = es.some((e) => e.isIntersecting); if (this.awake)
                this.loop(); });
            i.observe(this.box);
            this.watch.push(i);
        }
        this.frame(0);
        this.loop();
        return true;
    }
    destroy() { this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.rest); this.watch.forEach((w) => w.disconnect()); this.base.remove(); this.top.remove(); }
    restyle(p) { this.o = { ...this.o, palette: p }; this.touch(); }
    setHeat(on) { this.heat = on; this.touch(); }
    setPins(pins) {
        const at = new Map(spread(pins).map((x) => [x.id, x]));
        this.pins = pins.map((p) => ({ ...p, lng: at.get(p.id).lng, lat: at.get(p.id).lat }));
        if (this.seen && !reducedMotion())
            for (const p of pins)
                if (!this.seen.has(p.id) && (p.live || p.kind !== 'visitor'))
                    this.fresh.set(p.id, performance.now());
        this.seen = new Set(pins.map((p) => p.id));
        this.box.dataset.pins = String(pins.length);
        this.touch();
    }
    // ---------------------------------------------------------------- the camera
    size() { return { w: this.box.clientWidth, h: this.box.clientHeight }; }
    radius() { const { w, h } = this.size(); return 0.44 * Math.min(w, h) * this.globe.zoom; }
    /** Where a place is in the box, and whether it is on the side of the globe that faces us. */
    project(lng, lat) {
        const { w, h } = this.size();
        if (this.mode === 'globe')
            return this.onGlobe(lng * rad, lat * rad, w / 2, h / 2, this.radius());
        const s = 512 * 2 ** this.cam.z;
        return [(mx(lng) - this.cam.x) * s + w / 2, (my(clampLat(lat)) - this.cam.y) * s + h / 2, true];
    }
    onGlobe(l, p, cx, cy, R) {
        const l0 = this.globe.lng * rad, p0 = this.globe.lat * rad, cp = Math.cos(p), sp = Math.sin(p), dl = l - l0;
        let x = cp * Math.sin(dl), y = Math.cos(p0) * sp - Math.sin(p0) * cp * Math.cos(dl);
        const front = Math.sin(p0) * sp + Math.cos(p0) * cp * Math.cos(dl) > 0;
        // a point on the far side sits on the edge, so a coast that goes round the back closes along the edge
        if (!front) {
            const n = Math.hypot(x, y) || 1;
            x /= n;
            y /= n;
        }
        return [cx + x * R, cy - y * R, front];
    }
    zoomNow() { const { w, h } = this.size(); return this.mode === 'globe' ? globeZoom(w, h, 0) + Math.log2(this.globe.zoom) : this.cam.z; }
    fit(b, pad, max) {
        const { w, h } = this.size(), x0 = mx(b[0]), x1 = mx(b[2]), y0 = my(clampLat(b[3])), y1 = my(clampLat(b[1]));
        const s = Math.min((w - 2 * pad) / Math.max(1e-9, x1 - x0), (h - 2 * pad) / Math.max(1e-9, y1 - y0));
        return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.max(-1.5, Math.min(max, Math.log2(Math.max(1, s) / 512))) };
    }
    go(to, ms, done) {
        if (ms <= 0 || reducedMotion()) {
            this.cam = to;
            this.flight = null;
            this.touch();
            this.tell();
            done?.();
            return;
        }
        this.flight = { from: { ...this.cam }, to, t0: performance.now(), ms, ...(done ? { done } : {}) };
        this.loop();
    }
    frame(ms) {
        const { w, h } = this.size(), k = this.o.scale, home = this.o.home;
        if (!w || !h)
            return;
        if (this.mode === 'globe') {
            this.globe = { lng: (home[0] + home[2]) / 2, lat: Math.max(-35, Math.min(35, (home[1] + home[3]) / 2)), zoom: 1 };
            this.touch();
            this.tell();
            return;
        }
        const all = this.mode === 'world' ? this.pins.reduce((b, p) => [Math.min(b[0], p.lng), Math.min(b[1], p.lat), Math.max(b[2], p.lng), Math.max(b[3], p.lat)], [...home]) : home;
        this.go(this.fit(all, Math.min((this.mode === 'world' ? 48 : 16) * k, w / 6, h / 6), this.mode === 'world' ? DETAIL_ZOOM + 2 : FRAME_MAX_ZOOM), ms);
    }
    view(mode) { const flat = mode !== 'globe' && this.mode !== 'globe'; this.mode = mode; this.held = false; this.spider = null; this.box.dataset.view = mode; this.frame(flat ? 700 : 0); }
    hold() { this.held = true; }
    zoomBy(n) {
        this.hold();
        if (this.mode === 'globe') {
            this.globe.zoom = Math.max(0.7, Math.min(6, this.globe.zoom * 2 ** n));
            this.touch();
            return;
        }
        this.go({ ...this.cam, z: Math.max(-1.5, Math.min(MAX_ZOOM, this.cam.z + n)) }, 250);
    }
    flyTo(lng, lat, zoom, done, up = 0) {
        this.hold();
        if (this.mode === 'globe') {
            this.globe = { ...this.globe, lng, lat: Math.max(-80, Math.min(80, lat)) };
            this.touch();
            done?.();
            return;
        }
        const near = lng > STREETS[0] && lng < STREETS[2] && lat > STREETS[1] && lat < STREETS[3];
        const z = Math.max(this.cam.z, zoom ?? (near ? 9.5 : 5));
        this.go({ x: mx(lng), y: my(clampLat(lat)) + up / (512 * 2 ** z), z }, 600, done);
    }
    focus(id) {
        const p = this.pins.find((x) => x.id === id);
        if (p)
            this.flyTo(p.lng, p.lat, p.lng > STREETS[0] && p.lng < STREETS[2] && p.lat > STREETS[1] && p.lat < STREETS[3] ? 11 : 6, () => this.ev.select(id, this.spot(p.lng, p.lat)), cardLift(this.box.clientWidth, this.box.clientHeight));
    }
    spotOf(id) {
        const p = this.pins.find((x) => x.id === id), h = this.hits.find((x) => x.id === id);
        if (!p || this.mode === 'globe')
            return null;
        return this.spider?.ids.includes(id) && h ? { x: h.x, y: h.y, ...this.size() } : this.spot(p.lng, p.lat);
    }
    spot(lng, lat) { const [x, y] = this.project(lng, lat); return { x, y, ...this.size() }; }
    tell() {
        this.box.dataset.zoom = this.zoomNow().toFixed(2);
        if (this.mode === 'globe')
            return this.ev.moved(null);
        const { w, h } = this.size(), s = 512 * 2 ** this.cam.z;
        this.ev.moved([unmx(this.cam.x - w / 2 / s), unmy(this.cam.y + h / 2 / s), unmx(this.cam.x + w / 2 / s), unmy(this.cam.y - h / 2 / s)]);
    }
    // ---------------------------------------------------------------- pointer
    wire() {
        const el = this.top;
        if (this.o.wall || this.o.lite)
            return;
        const at = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        const near = (p, reach) => this.hits.map((h) => ({ h, d: Math.hypot(h.x - p.x, h.y - p.y) })).filter((q) => q.d <= q.h.r + reach).sort((a, b) => a.d - b.d)[0]?.h;
        const pan = (dx, dy) => {
            this.hold();
            this.flight = null;
            if (this.mode === 'globe') {
                const g = 180 / Math.PI / this.radius();
                this.globe = { ...this.globe, lng: this.globe.lng - dx * g, lat: Math.max(-80, Math.min(80, this.globe.lat + dy * g)) };
            }
            else {
                const s = 512 * 2 ** this.cam.z;
                this.cam = { ...this.cam, x: this.cam.x - dx / s, y: Math.max(0, Math.min(1, this.cam.y - dy / s)) };
            }
            this.touch();
        };
        const zoomAt = (p, n) => {
            this.hold();
            this.flight = null;
            if (this.mode === 'globe') {
                this.globe.zoom = Math.max(0.7, Math.min(6, this.globe.zoom * 2 ** n));
                return this.touch();
            }
            const { w, h } = this.size(), z = Math.max(-1.5, Math.min(MAX_ZOOM, this.cam.z + n)), a = 512 * 2 ** this.cam.z, b = 512 * 2 ** z, fx = p.x - w / 2, fy = p.y - h / 2;
            this.cam = { x: this.cam.x + fx / a - fx / b, y: this.cam.y + fy / a - fy / b, z };
            this.touch();
        };
        const byHand = () => { this.moving = true; clearTimeout(this.rest); this.rest = setTimeout(() => { this.moving = false; this.touch(); }, 140); };
        let drag = null;
        el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) {
            drag = { ...at(e), far: false };
            el.setPointerCapture(e.pointerId);
        } });
        el.addEventListener('pointermove', (e) => {
            const p = at(e);
            if (!drag) {
                el.style.cursor = near(p, 4) ? 'pointer' : 'grab';
                return;
            }
            if (!drag.far && Math.hypot(p.x - drag.x, p.y - drag.y) < 4)
                return;
            byHand();
            pan(p.x - drag.x, p.y - drag.y);
            drag = { ...p, far: true };
        });
        let dragged = false;
        el.addEventListener('pointerup', () => { dragged = !!drag?.far; drag = null; if (dragged)
            this.tell(); });
        el.addEventListener('wheel', (e) => { e.preventDefault(); byHand(); zoomAt(at(e), Math.max(-0.5, Math.min(0.5, -e.deltaY / 300))); this.tell(); }, { passive: false });
        // one finger scrolls the page (in full screen it moves the map), two move and zoom the map
        let one = null, two = null;
        const fingers = (e) => { const a = at(e.touches[0]), b = at(e.touches[1]); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
        el.addEventListener('touchstart', (e) => { one = this.o.full && e.touches.length === 1 ? { ...at(e.touches[0]), far: false } : null; if (e.touches.length === 2)
            two = fingers(e); }, { passive: true });
        el.addEventListener('touchmove', (e) => {
            if (one && e.touches.length === 1) {
                const p = at(e.touches[0]);
                if (!one.far && Math.hypot(p.x - one.x, p.y - one.y) < 6)
                    return;
                e.preventDefault();
                byHand();
                pan(p.x - one.x, p.y - one.y);
                one = { ...p, far: true };
                return;
            }
            if (e.touches.length !== 2 || !two)
                return;
            e.preventDefault();
            byHand();
            const n = fingers(e);
            pan(n.x - two.x, n.y - two.y);
            zoomAt(n, Math.log2(n.d / two.d));
            two = n;
        }, { passive: false });
        el.addEventListener('touchend', () => { if (two || one?.far)
            this.tell(); two = one = null; });
        el.addEventListener('click', (e) => {
            if (dragged) {
                dragged = false;
                return;
            }
            const h = near(at(e), REACH - 6);
            if (!h) {
                if (this.spider) {
                    this.spider = null;
                    this.touch();
                }
                return this.ev.select(null, null);
            }
            if (h.id) {
                const p = this.pins.find((q) => q.id === h.id), up = cardLift(this.box.clientWidth, this.box.clientHeight);
                if (p && up && this.mode !== 'globe' && h.y > this.box.clientHeight * 0.35)
                    this.flyTo(p.lng, p.lat, this.cam.z, undefined, up);
                return this.ev.select(h.id, { x: h.x, y: h.y, ...this.size() });
            }
            const x = this.bubbles.find((q) => q.key === h.key);
            if (!x)
                return;
            this.hold();
            const z = this.mode === 'globe' ? null : splitZoom(this.pins.filter((p) => x.ids.includes(p.id)).map((p) => clusterIn(p, this.o.palette)), this.cam.z, MAX_ZOOM, (n) => radiusAt(n, this.o.scale));
            if (z === null) {
                this.spider = { ids: x.ids.slice(0, 40), at: [x.lng, x.lat], zoom: this.zoomNow() };
                this.touch();
            }
            else {
                this.spider = null;
                this.go({ x: mx(x.lng), y: my(x.lat), z: Math.min(MAX_ZOOM, z + 0.2) }, 600);
            }
        });
    }
    // ---------------------------------------------------------------- drawing
    touch() { this.stale = true; this.loop(); }
    loop() { if (!this.dead && this.data) {
        cancelAnimationFrame(this.raf);
        this.raf = requestAnimationFrame((t) => this.step(t));
    } }
    step(t) {
        if (this.dead || !this.awake)
            return;
        const quiet = reducedMotion();
        if (this.flight) {
            const f = this.flight, p = Math.min(1, Math.max(0, (t - f.t0) / f.ms)), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
            this.cam = { x: f.from.x + (f.to.x - f.from.x) * e, y: f.from.y + (f.to.y - f.from.y) * e, z: f.from.z + (f.to.z - f.from.z) * e };
            this.stale = true;
            if (p >= 1) {
                this.flight = null;
                this.moving = false;
                this.tell();
                f.done?.();
            }
        }
        const sway = this.mode === 'globe' && !this.held && !quiet;
        if (sway && t - this.last > 40) {
            const c = (this.o.home[0] + this.o.home[2]) / 2;
            this.globe.lng = c + 35 * Math.sin(t / 9000);
            this.stale = true;
        }
        if (this.stale) {
            this.stale = false;
            this.last = t;
            if (!this.slide())
                this.drawBase();
            this.drawPins(t);
            if (this.moving || this.flight)
                this.ev.moving?.();
        }
        else if (t - this.last > 100) {
            this.last = t;
            this.drawPins(t);
        }
        if (this.flight || sway || this.fresh.size || (!quiet && this.pins.some((p) => p.live)))
            this.raf = requestAnimationFrame((n) => this.step(n));
    }
    /** Moves the last picture to where the camera is now; false when it must be drawn: at rest, or when it no longer fills the box. */
    slide() {
        const a = this.drawn, { w, h } = this.size();
        if ((!this.moving && !this.flight) || !a || this.mode === 'globe')
            return false;
        const f = 2 ** (this.cam.z - a.z), s = 512 * 2 ** this.cam.z, mx0 = (a.x - this.cam.x) * s, my0 = (a.y - this.cam.y) * s;
        if (Math.abs(mx0) > w * 0.3 || Math.abs(my0) > h * 0.3 || f < 0.7 || f > 1.6)
            return false;
        this.base.style.transform = `translate(${mx0 + (w * (1 - f)) / 2}px, ${my0 + (h * (1 - f)) / 2}px) scale(${f})`;
        return true;
    }
    sheet(c) {
        const { w, h } = this.size(), dpr = Math.min(2, window.devicePixelRatio || 1);
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
            c.width = Math.round(w * dpr);
            c.height = Math.round(h * dpr);
        }
        const g = c.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        return { g, w, h };
    }
    drawBase() {
        const { g, w, h } = this.sheet(this.base), d = this.data, c = this.o.palette, k = this.o.scale, globe = this.mode === 'globe', z = this.zoomNow();
        if (!w || !h)
            return;
        this.base.style.transform = '';
        this.drawn = globe ? null : { ...this.cam };
        const s = 512 * 2 ** this.cam.z, R = this.radius(), ox = w / 2 - this.cam.x * s, oy = h / 2 - this.cam.y * s;
        const trace = (list, closed) => {
            g.beginPath();
            for (const sh of list)
                for (const p of sh.parts) {
                    if (globe) {
                        const pts = p.r.map((q) => this.onGlobe(q[0], q[1], w / 2, h / 2, R));
                        if (!pts.some((q) => q[2]))
                            continue;
                        let on = false;
                        for (const q of pts) {
                            if (!closed && !q[2]) {
                                on = false;
                                continue;
                            }
                            if (on)
                                g.lineTo(q[0], q[1]);
                            else
                                g.moveTo(q[0], q[1]);
                            on = true;
                        }
                    }
                    else {
                        const b = p.box;
                        if (b[2] * s + ox < -5 || b[0] * s + ox > w + 5 || b[3] * s + oy < -5 || b[1] * s + oy > h + 5)
                            continue;
                        p.m.forEach((q, i) => { if (i)
                            g.lineTo(q[0] * s + ox, q[1] * s + oy);
                        else
                            g.moveTo(q[0] * s + ox, q[1] * s + oy); });
                    }
                }
        };
        const fill = (list, colour) => { trace(list, true); g.fillStyle = colour; g.fill('evenodd'); };
        const line = (list, colour, width, alpha = 1, dash = []) => { trace(list, false); g.strokeStyle = colour; g.lineWidth = width; g.globalAlpha = alpha; g.setLineDash(dash); g.lineJoin = 'round'; g.stroke(); g.globalAlpha = 1; g.setLineDash([]); };
        const of = (list, key, v) => list.filter((x) => x.props[key] === v);
        const world = globe || this.o.lite ? d.lite : d.world;
        if (globe) {
            g.beginPath();
            g.arc(w / 2, h / 2, R, 0, Math.PI * 2);
            g.fillStyle = c.water;
            g.fill();
        }
        else {
            g.fillStyle = c.water;
            g.fillRect(0, 0, w, h);
        }
        const land = of(world, 'k', 'land');
        fill(land, c.land);
        line(land, c.shore, 0.8 * k);
        fill(of(world, 'k', 'lake'), c.water);
        if (z > 2.5)
            line(of(world, 'k', 'province'), c.border, 0.6 * k, 0.6, [3 * k, 2 * k]);
        line(of(world, 'k', 'border'), c.border, 0.9 * k);
        if (globe) {
            g.beginPath();
            g.arc(w / 2, h / 2, R, 0, Math.PI * 2);
            g.strokeStyle = c.shore;
            g.lineWidth = 1.2 * k;
            g.stroke();
        }
        const near = !globe && this.o.detail && !this.o.lite && z >= DETAIL_ZOOM;
        if (near) {
            const a = this.project(STREETS[0], STREETS[3]), b = this.project(STREETS[2], STREETS[1]);
            g.save();
            g.beginPath();
            g.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
            g.clip();
            g.fillStyle = c.land;
            g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
            fill(of(d.regions, 'k', 'muni'), c['land-2']);
            fill(d.water, c.water);
            line(d.water, c.shore, 0.9 * k);
            const borders = of(d.regions, 'k', 'border');
            if (z >= 7)
                line(of(borders, 'lvl', 'muni'), c.border, 0.8 * k, 0.55, [2 * k, 2 * k]);
            if (z >= 6)
                line(of(borders, 'lvl', 'region'), c.border, 1.1 * k, 0.8);
            if (z >= 8)
                line(of(d.regions, 'k', 'arterial'), c['road-2'], 0.8 * k);
            line(d.highways, c.highway, Math.max(0.8, Math.min(2.4, z - 6.5)) * k);
            g.restore();
        }
        if (this.heat) {
            g.save();
            for (const p of this.pins) {
                const [x, y, on] = this.project(p.lng, p.lat), r = Math.max(24, Math.min(70, 16 + z * 5)) * k, col = p.level === 'hot' ? c.hot : c.visitor;
                if (!on || x < -r || y < -r || x > w + r || y > h + r)
                    continue;
                const q = g.createRadialGradient(x, y, 0, x, y, r);
                q.addColorStop(0, col.replace(/^rgb\(/, 'rgba(').replace(/\)$/, ',.32)'));
                q.addColorStop(1, 'rgba(0,0,0,0)');
                g.fillStyle = q;
                g.fillRect(x - r, y - r, 2 * r, 2 * r);
            }
            g.restore();
        }
        if (this.o.lite || globe)
            return;
        // names, the biggest first, none on another
        const taken = [];
        const inside = (p) => p[0] > STREETS[0] && p[0] < STREETS[2] && p[1] > STREETS[1] && p[1] < STREETS[3];
        const label = (list, size, colour) => {
            g.font = `600 ${size}px system-ui, sans-serif`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.lineJoin = 'round';
            for (const f of [...list].sort((a, b) => Number(a.props.rank) - Number(b.props.rank))) {
                const [x, y0] = this.project(f.at[0], f.at[1]), t = String(f.props.name ?? ''), y = y0 + size * 1.35;
                if (x < 0 || y < 0 || x > w || y > h)
                    continue;
                const half = g.measureText(t).width / 2 + 4, b = [x - half, y - size * 0.7, x + half, y + size * 0.7];
                if (b[0] < 0 || b[2] > w || taken.some((q) => b[0] < q[2] && q[0] < b[2] && b[1] < q[3] && q[1] < b[3]))
                    continue;
                taken.push(b);
                g.lineWidth = 3 * k;
                g.strokeStyle = c.halo;
                g.strokeText(t, x, y);
                g.fillStyle = colour;
                g.fillText(t, x, y);
            }
        };
        const rank = z < 2.5 ? 1 : z < 4 ? 2 : z < 5 ? 3 : 9;
        label(of(world, 'k', 'city').filter((f) => Number(f.props.rank) <= rank && !(near && inside(f.at))), 12 * k, c.label);
        if (near) {
            label(d.cities, 14 * k, c.label);
            if (z >= 8)
                label(of(d.regions, 'k', 'town'), 11.5 * k, c['label-2']);
        }
    }
    drawPins(t) {
        const { g, w, h } = this.sheet(this.top), c = this.o.palette, k = this.o.scale, z = this.zoomNow(), quiet = reducedMotion();
        if (!w || !h)
            return;
        if (this.spider && Math.abs(this.spider.zoom - z) > 0.4)
            this.spider = null;
        const open = new Set(this.spider?.ids ?? []), grouped = groupPins(this.pins, c, z, k, open);
        this.bubbles = grouped.clusters;
        this.lone = grouped.lone;
        this.hits = [];
        this.box.dataset.clusters = String(grouped.clusters.length);
        const off = this.spider ? spiderOffsets(this.spider.ids.length, 30 * k) : [];
        const breath = quiet ? 0.4 : (Math.sin((t / 4000) * Math.PI * 2) + 1) / 2;
        const ring = (x, y, r, fill, alpha) => { g.globalAlpha = alpha; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.globalAlpha = 1; };
        for (const p of [...this.lone].sort((a, b) => a.score - b.score)) {
            let [x, y, on] = this.project(p.lng, p.lat);
            const i = this.spider?.ids.indexOf(p.id) ?? -1;
            if (this.spider && i >= 0) {
                const m = this.project(this.spider.at[0], this.spider.at[1]);
                [x, y, on] = [m[0] + off[i][0], m[1] + off[i][1], m[2]];
                g.beginPath();
                g.moveTo(m[0], m[1]);
                g.lineTo(x, y);
                g.strokeStyle = c['label-2'];
                g.lineWidth = k;
                g.globalAlpha = 0.6;
                g.stroke();
                g.globalAlpha = 1;
            }
            if (!on || x < -30 || y < -30 || x > w + 30 || y > h + 30)
                continue;
            const col = pinColour(p, c), lead = p.kind === 'lead', order = p.kind === 'order', r = (p.level === 'hot' ? 7.5 : !lead && !order && !p.live ? 4.5 : 6.5) * k * (this.o.lite ? 0.75 : 1);
            if (p.live)
                ring(x, y, (10 + 7 * breath) * k * (this.o.lite ? 0.75 : 1), col, 0.3 - 0.18 * breath);
            const born = this.fresh.get(p.id);
            if (born !== undefined) {
                const f = (t - born) / 1800;
                if (f >= 1)
                    this.fresh.delete(p.id);
                else {
                    g.globalAlpha = 0.7 * (1 - f);
                    g.beginPath();
                    g.arc(x, y, (6 + 42 * (1 - (1 - f) ** 3)) * k, 0, Math.PI * 2);
                    g.strokeStyle = col;
                    g.lineWidth = 2 * k;
                    g.stroke();
                    g.globalAlpha = 1;
                }
            }
            ring(x, y, r, lead ? c.bubble : col, 1);
            g.lineWidth = (lead ? 3.2 : order ? 2.4 : 1.5) * k;
            g.strokeStyle = lead ? col : order ? '#ffffff' : c.halo;
            g.stroke();
            this.hits.push({ id: p.id, x, y, r });
        }
        for (const x of [...this.fresh.keys()])
            if (!this.lone.some((p) => p.id === x))
                this.fresh.delete(x);
        for (const b of grouped.clusters) {
            const [x, y, on] = this.project(b.lng, b.lat), r = (b.n >= 40 ? 21 : b.n >= 10 ? 17 : 14) * k * (this.o.lite ? 0.75 : 1);
            if (!on || x < -30 || y < -30 || x > w + 30 || y > h + 30)
                continue;
            ring(x, y, r, c.bubble, 1);
            g.lineWidth = (b.hot ? 4 : 3) * k;
            g.strokeStyle = b.colour;
            g.stroke();
            g.fillStyle = c['bubble-ink'];
            g.font = `600 ${(this.o.lite ? 11 : 13) * k}px system-ui, sans-serif`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(b.n > 999 ? '999+' : String(b.n), x, y + 0.5);
            this.hits.push({ key: b.key, x, y, r });
        }
    }
}

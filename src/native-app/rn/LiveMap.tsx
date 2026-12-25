import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import type { Block } from '../view';
import { SOUTHERN_ONTARIO, STREETS, WORLD, ATTRIBUTION, filesAt, inBounds, overlaps, type Bounds } from '../../live-map/config.ts';
import { kindWords, pageOf, placeOf, readLiveData, sortPins, sourceWords, spent, spread, weight, type LivePin } from '../../live-map/model.ts';
import { DARK, LIGHT, pinColour, type Palette } from '../../live-map/palette.ts';
import { NO_TILES, mapStyle, readStatus, type TilesReady } from '../../live-map/style.ts';
import { Button, Card, H2, P, Row } from './ui';
import { VisitorMap } from './VisitorMap';
import { radius, space, type, useTheme } from './theme';

// The Live map in the phone app: the website's own street map and pins, drawn natively by MapLibre from the site's files.
// @maplibre/maplibre-react-native is an optional peer (a require in try/catch is optional to Metro): an app that has not
// installed it, or was built before it was added, shows the dots of VisitorMap and the list instead. Its types are not named here, so
// such an app still type checks.
type Any = ComponentType<Record<string, unknown> & { children?: ReactNode }>;
interface Native { Map: Any; Camera: Any; GeoJSONSource: Any; Layer: Any }
interface CameraRef { fitBounds(b: Bounds, o?: object): void; easeTo(o: object): void }
const ml = (() => { try { const m = require('@maplibre/maplibre-react-native') as Partial<Native>; return m.Map && m.Camera && m.GeoJSONSource && m.Layer ? (m as Native) : null; } catch { return null; } })();

export interface LiveMapProps {
  /** https://the-site: its /live-map files are used */
  site: string;
  /** the answer of live-map/server.ts */
  data: unknown;
  home?: Bounds;
  /** the home view's name */
  area?: string;
  /** opens a record's page */
  onOpen?: (href: string) => void;
  /** the dots drawn when the map cannot be */
  b?: Extract<Block, { t: 'map' }>;
  /** the brand's own map colours */
  colours?: { light?: Partial<Palette>; dark?: Partial<Palette> };
  words?: { lead: string; order: string };
}
const LIST = 8;
export function LiveMap({ site, data: raw, home = SOUTHERN_ONTARIO, area = 'Area', onOpen, b, colours, words = { lead: 'Lead', order: 'Order' } }: LiveMapProps) {
  const { c, dark } = useTheme();
  const data = useMemo(() => readLiveData(raw), [raw]);
  const pins = useMemo(() => sortPins(data?.pins ?? []), [data]);
  const [tiles, setTiles] = useState<TilesReady | null>(null), [sel, setSel] = useState<string | null>(null), [world, setWorld] = useState(false);
  const camera = useRef<CameraRef | null>(null), source = useRef<{ getClusterExpansionZoom(id: number): Promise<number> } | null>(null), files = useMemo(() => filesAt(`${site.replace(/\/$/, '')}/live-map`), [site]);
  const palette = useMemo<Palette>(() => (dark ? { ...DARK, ...colours?.dark } : { ...LIGHT, ...colours?.light }), [dark, colours]);
  useEffect(() => {
    if (!ml) return;
    let gone = false;
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000);
    fetch(files.status, { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((s) => { if (!gone) setTiles(readStatus(s)); }).catch(() => { if (!gone) setTiles(NO_TILES); }).finally(() => clearTimeout(t));
    return () => { gone = true; stop.abort(); clearTimeout(t); };
  }, [files]);
  const wide = home[2] - home[0] > 200;
  const style = useMemo(() => (tiles ? mapStyle({ files, tiles, palette, detail: !wide && overlaps(home, STREETS), tileUrl: (p) => `pmtiles://${p}` }) : null), [files, tiles, palette, wide, home]);
  const placed = pins.filter((p) => p.lat !== null && p.lng !== null);
  const shape = useMemo(() => {
    const at = new Map(spread(placed.map((p) => ({ id: p.id, lng: p.lng!, lat: p.lat! }))).map((x) => [x.id, x]));
    return { type: 'FeatureCollection', features: placed.map((p) => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [at.get(p.id)!.lng, at.get(p.id)!.lat] },
      properties: { id: p.id, kind: p.kind, c: pinColour(p, palette), hot: p.level === 'hot' ? 1 : 0, live: p.live ? 1 : 0, w: weight(p) } })) };
  }, [pins, palette]); // eslint-disable-line react-hooks/exhaustive-deps -- placed comes from pins
  const outside = world || wide ? 0 : placed.filter((p) => !inBounds(p.lng!, p.lat!, home)).length;
  const frame = (w: boolean) => { setWorld(w); setSel(null); camera.current?.fitBounds(w ? WORLD : home, { padding: { top: 24, bottom: 24, left: 24, right: 24 }, duration: 700 }); };
  const show = (p: LivePin) => { setSel(p.id); if (p.lat !== null) camera.current?.easeTo({ center: [p.lng, p.lat], zoom: inBounds(p.lng!, p.lat!, STREETS) ? 10 : 5, duration: 600 }); };
  const one = pins.find((p) => p.id === sel);
  const press = (e: { nativeEvent?: { features?: Array<{ properties?: Record<string, unknown>; geometry?: { coordinates?: [number, number] } }> } }) => {
    const f = e.nativeEvent?.features?.[0];
    if (!f) return;
    const center = f.geometry?.coordinates;
    if (f.properties?.cluster_id !== undefined) {
      if (center) void Promise.resolve(source.current?.getClusterExpansionZoom(Number(f.properties.cluster_id))).catch(() => undefined).then((z) => camera.current?.easeTo({ center, zoom: Math.min(14, (z ?? 9) + 0.2), duration: 500 }));
      return;
    }
    setSel(String(f.properties?.id ?? '') || null);
  };
  const is = (k: string) => ['==', ['get', k], 1], col = ['get', 'c'], alone = ['!', ['has', 'point_count']];
  const live = pins.filter((p) => p.live || p.kind !== 'visitor').slice(0, LIST);
  if (!data) return b ? <VisitorMap b={b} /> : <P quiet>The visitors could not be loaded.</P>;
  return (
    <View style={{ gap: space.m }}>
      {!ml ? (b ? <VisitorMap b={b} /> : null) : (
        <View style={{ height: 380, borderRadius: radius.inner, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: palette.water }}>
          {style ? (
            <ml.Map style={{ flex: 1 }} mapStyle={style} attribution={false} logo={false} compass={false} touchRotate={false} touchPitch={false} accessibilityLabel={`${data.live_now} on the site now. The list below says the same.`}>
              <ml.Camera ref={camera} initialViewState={{ bounds: home, padding: { top: 24, bottom: 24, left: 24, right: 24 } }} maxZoom={14} />
              <ml.GeoJSONSource ref={source} id="pins" data={shape} cluster clusterRadius={34} clusterMaxZoom={12} clusterProperties={{ hot: ['+', ['get', 'hot']], live: ['+', ['get', 'live']] }} onPress={press} hitbox={{ top: 22, right: 22, bottom: 22, left: 22 }}>
                <ml.Layer id="pin-glow" type="circle" filter={['all', alone, is('live')]} paint={{ 'circle-color': col, 'circle-radius': 15, 'circle-opacity': 0.25 }} />
                <ml.Layer id="pin" type="circle" filter={alone} paint={{ 'circle-color': ['case', ['==', ['get', 'kind'], 'lead'], palette.bubble, col], 'circle-radius': ['case', is('hot'), 7.5, 6.5],
                  'circle-stroke-color': ['case', ['==', ['get', 'kind'], 'lead'], col, ['==', ['get', 'kind'], 'order'], '#ffffff', palette.halo], 'circle-stroke-width': ['match', ['get', 'kind'], 'lead', 3.2, 'order', 2.4, 1.5] }} />
                <ml.Layer id="cluster" type="circle" filter={['has', 'point_count']} paint={{ 'circle-color': palette.bubble, 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 18, 40, 22], 'circle-stroke-width': 3,
                  'circle-stroke-color': ['case', ['>', ['get', 'hot'], 0], palette.hot, ['>', ['get', 'live'], 0], palette.visitor, palette.past] }} />
                <ml.Layer id="cluster-n" type="symbol" filter={['has', 'point_count']} layout={{ 'text-field': ['to-string', ['get', 'point_count']], 'text-font': ['noto-medium'], 'text-size': 13, 'text-allow-overlap': true }} paint={{ 'text-color': palette['bubble-ink'] }} />
              </ml.GeoJSONSource>
            </ml.Map>
          ) : null}
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(ATTRIBUTION.href)} hitSlop={12} style={{ position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: c.card, borderTopLeftRadius: 6 }}>
            <Text style={{ color: c.text2, fontSize: 11 }}>{'\u00a9'} {ATTRIBUTION.text}</Text>
          </Pressable>
        </View>
      )}
      {ml && !wide ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Button kind={world ? 'quiet' : 'primary'} title={area} onPress={() => frame(false)} />
        <Button kind={world ? 'primary' : 'quiet'} title={outside ? `World, ${outside} more` : 'World'} onPress={() => frame(true)} />
      </View> : null}
      <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{data.live_now} on the site now, {data.today} today{data.stale ? ' (not the newest)' : ''}</Text>
      {one ? (
        <Card>
          <H2>{placeOf(one)}</H2>
          <P>{kindWords(one, words)}</P>
          <P quiet>{[one.title, pageOf({ title: null, path: one.path }), one.source ? sourceWords(one.source) : null, spent(one.seconds)].filter(Boolean).join(', ')}</P>
          {one.href && onOpen ? <Button title={`Open ${(one.kind === 'order' ? words.order : words.lead).toLowerCase()}`} onPress={() => onOpen(one.href!)} /> : null}
          <Button kind="quiet" title="Close" onPress={() => setSel(null)} />
        </Card>
      ) : null}
      {live.map((p) => <Row key={p.id} title={placeOf(p)} detail={[kindWords(p, words), pageOf(p)].filter(Boolean).join(', ')} trailing={p.live ? spent(p.seconds) ?? 'now' : undefined} onPress={() => show(p)} />)}
      {!pins.length ? <P quiet>No one is on the site right now.</P> : null}
    </View>
  );
}

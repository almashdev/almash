'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { installBugRing, bugRingEntries } from "./install.js";
import { capturePage, captureScreen } from "./capture.js";
import { describeOverlays, placedOverlay } from "../ui/bug-overlay.js";
import { BUG_REPORT, BUG_SHOT, bugGroup, bugQueue, bugSend, postBugReport } from "./queue.js";
import { MultiPhoto } from "../uploads/MultiPhoto.js";
import { Refused } from "../uploads/core.js";
import { MAX_SHOTS, MAX_SHOT_BYTES, MIN_HAPPENED, SEVERITIES } from "./logs.js";
export function BugReportButton({ portal, mineHref, endpoint = '/api/bug-report', buttonClass = 'akbr-btn', primaryClass = 'akbr-btn akbr-btn--primary', showLabel = true, uploads }) {
    const dlg = useRef(null);
    const idp = useId();
    const [busy, setBusy] = useState(null);
    const going = useRef(false); // the button is drawn disabled a moment after the press: a quick second press sent the report twice
    const [pics, setPics] = useState([]);
    const [happened, setHappened] = useState('');
    const [expected, setExpected] = useState('');
    const [steps, setSteps] = useState('');
    const [severity, setSeverity] = useState('');
    const [error, setError] = useState(null);
    const [sent, setSent] = useState(null);
    /** the report's key while its pictures go through the queue; null: they go with the report */
    const [key, setKey] = useState(null);
    /** the report waits for this many pictures */
    const [waits, setWaits] = useState(0);
    const [canScreen, setCanScreen] = useState(false);
    // r50 (3900): while a pop-up, drawer or sheet is open (a native modal dialog makes everything outside it inert, and others can
    // cover the header), a copy of the button is shown inside that pop-up (or above it), so a bug can always be reported
    const [over, setOver] = useState(null);
    const [mounted, setMounted] = useState(false);
    const trigger = useRef(null);
    const popup = useRef('');
    useEffect(() => {
        let raf = 0;
        const check = () => { raf = 0; const o = placedOverlay(trigger.current, dlg.current); setOver((was) => (was?.el === o?.el && was?.mode === o?.mode && was?.top === o?.top ? was : o)); };
        const later = () => { if (!raf)
            raf = requestAnimationFrame(check); };
        const mo = new MutationObserver(later);
        mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'hidden', 'class', 'inert'] });
        window.addEventListener('resize', later);
        later();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMounted(true);
        return () => { mo.disconnect(); window.removeEventListener('resize', later); if (raf)
            cancelAnimationFrame(raf); };
    }, []);
    const live = useRef([]);
    useEffect(() => { live.current = pics; }, [pics]);
    useEffect(() => { installBugRing(); return () => live.current.forEach((p) => URL.revokeObjectURL(p.url)); }, []);
    const drop = (i) => { const gone = pics[i]; setPics((x) => x.filter((p) => p !== gone)); if (gone)
        setTimeout(() => URL.revokeObjectURL(gone.url), 1000); };
    const add = (blob, auto = false, into = key) => {
        if (!blob)
            return;
        if (into && uploads) {
            const group = bugGroup(into);
            if (uploads.group(group).length >= MAX_SHOTS)
                return;
            // the page's own picture stays sharp; a photo is made smaller by the queue
            const id = uploads.add({ group, file: blob, name: blob instanceof File ? blob.name : '', sender: BUG_SHOT, args: { group: into, kind: auto ? 'auto' : 'upload' }, shrink: blob.type !== 'image/png' || blob.size > MAX_SHOT_BYTES, limit: { accept: 'image/*', bytes: MAX_SHOT_BYTES } });
            if (!id)
                setError(uploads.words.signIn);
            return;
        }
        if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) {
            setError('Pictures must be PNG, JPEG or WebP images.');
            return;
        }
        if (blob.size > MAX_SHOT_BYTES) {
            setError('Each picture must be under 5 MB.');
            return;
        }
        setPics((p) => (p.length >= MAX_SHOTS ? p : [...p, { blob, url: URL.createObjectURL(blob), auto }]));
    };
    async function open() {
        setError(null);
        setSent(null);
        setWaits(0);
        // the pop-ups open now go with the report (their title and test id); the picture shows them as they are
        popup.current = describeOverlays(dlg.current);
        setBusy('capture');
        const shot = await capturePage();
        setBusy(null);
        setCanScreen(!!navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices);
        pics.forEach((p) => URL.revokeObjectURL(p.url));
        setPics([]);
        // what an earlier form left without sending goes; one that was sent keeps its pictures
        const box = bugQueue(uploads), next = box ? crypto.randomUUID() : null;
        if (key && !sentKey.current)
            uploads?.clear(bugGroup(key));
        sentKey.current = false;
        setKey(next);
        if (shot)
            add(shot, true, next);
        dlg.current?.showModal();
    }
    /** the form was put away without sending: its pictures are not sent for nothing */
    const sentKey = useRef(false);
    const cancel = () => { if (key && !sentKey.current) {
        uploads?.clear(bugGroup(key));
        setKey(null);
    } };
    async function grabScreen() {
        dlg.current?.close();
        const shot = await captureScreen();
        dlg.current?.showModal();
        if (shot)
            add(shot);
        else
            setError('The screen was not captured. Choose a picture instead.');
    }
    async function send(e) {
        e.preventDefault();
        if (happened.trim().length < MIN_HAPPENED) {
            setError(`Describe what happened in at least ${MIN_HAPPENED} characters.`);
            return;
        }
        if (!severity) {
            setError('Choose how bad it is.');
            return;
        }
        const group = key && uploads ? bugGroup(key) : null, how = group ? bugSend(uploads, group) : null, first = group ? uploads.group(group)[0]?.args.kind === 'auto' : pics[0]?.auto === true, many = group ? uploads.group(group).length : pics.length;
        if (how === 'stuck') {
            setError('A picture was not sent. Retry it or remove it, then send the report.');
            return;
        }
        if (going.current)
            return;
        going.current = true;
        setBusy('send');
        setError(null);
        const report = {
            happened, expected, steps, severity, portal, page: window.location.pathname + window.location.search, auto_shot: first,
            logs: bugRingEntries(),
            context: { viewport: `${window.innerWidth}x${window.innerHeight}`, screen: `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}`, dpr: window.devicePixelRatio,
                device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'phone or tablet' : 'computer', browser: navigator.userAgent,
                platform: navigator.userAgentData?.platform ?? navigator.platform, language: navigator.language,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, online: navigator.onLine, title: document.title, tab: new URLSearchParams(window.location.search).get('tab') ?? '',
                capture: first ? 'page' : many ? 'upload' : 'none', popup: popup.current }
        };
        const clean = () => { setHappened(''); setExpected(''); setSteps(''); setSeverity(''); };
        if (group && uploads) {
            const args = { ...report, group: key };
            const later = () => {
                // it waits on this device and goes by itself, also after the page was closed
                if (!uploads.finishWhenSent({ group, kind: BUG_REPORT, args, label: 'Your bug report', href: mineHref })) {
                    setError(uploads.words.signIn);
                    return;
                }
                sentKey.current = true;
                setWaits(uploads.unsent(group));
                setSent('your report');
                clean();
            };
            try {
                if (how === 'later') {
                    later();
                    return;
                }
                const number = await postBugReport(endpoint, args, uploads.results(group));
                sentKey.current = true;
                uploads.clear(group);
                setSent(number ?? 'your report');
                clean();
            }
            catch (e) {
                if (e instanceof Refused)
                    setError(e.message);
                else
                    later();
            }
            finally {
                going.current = false;
                setBusy(null);
            }
            return;
        }
        const fd = new FormData();
        fd.set('report', JSON.stringify(report));
        pics.forEach((p, i) => fd.append('shot', p.blob, `shot-${i + 1}.${p.blob.type.split('/')[1]}`));
        try {
            const res = await fetch(endpoint, { method: 'POST', body: fd });
            const j = (await res.json().catch(() => ({})));
            if (!res.ok || !j.ok) {
                setError(j.message ?? 'The report was not sent. Try again.');
                return;
            }
            setSent(j.data?.number ?? 'your report');
            clean();
            pics.forEach((p) => URL.revokeObjectURL(p.url));
            setPics([]);
        }
        catch {
            setError('The report was not sent (no connection). Try again.');
        }
        finally {
            going.current = false;
            setBusy(null);
        }
    }
    const bug = _jsxs("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z" }), _jsx("path", { d: "M12 9v9M4 13h4M16 13h4M5 7l3 2M19 7l-3 2M5 19l3-2M19 19l-3-2M10 5l-1-2M14 5l1-2" })] });
    return (_jsxs(_Fragment, { children: [over && createPortal(_jsxs("button", { type: "button", className: "akbr-float", style: over.top === undefined ? undefined : { top: over.top }, title: "Report a bug", onClick: open, disabled: busy === 'capture', "data-testid": "bug-report-float", "data-bug-report-ui": true, children: [bug, _jsx("span", { children: busy === 'capture' ? 'Capturing…' : 'Report a bug' })] }), over.mode === 'inside' ? over.el : document.body), _jsxs("button", { ref: trigger, type: "button", className: buttonClass, title: "Report a bug", onClick: open, disabled: busy === 'capture', "data-testid": "bug-report-open", "data-guide": "bug-report-open", "data-bug-report-ui": true, children: [bug, showLabel ? _jsx("span", { children: busy === 'capture' ? 'Capturing…' : 'Report a bug' }) : null] }), mounted ? createPortal(_jsx("dialog", { ref: dlg, className: "akbr-dialog", "aria-labelledby": `${idp}-t`, "data-testid": "bug-report-dialog", "data-bug-report-ui": true, onCancel: (e) => { if (e.target === e.currentTarget)
                    cancel(); /* a closed file picker says cancel too */ }, onPaste: (e) => { for (const it of Array.from(e.clipboardData.items))
                    if (it.kind === 'file')
                        add(it.getAsFile()); }, children: sent ? (_jsxs("div", { className: "akbr-stack", children: [_jsx("h2", { id: `${idp}-t`, "data-guide": "bug-report-sent", children: waits ? 'Thank you: your report is on its way' : sent === 'your report' ? 'Thank you: your report is sent' : `Thank you: ${sent} is sent` }), waits ? _jsxs("p", { children: [waits === 1 ? 'Its last picture is' : `Its last ${waits} pictures are`, " still going out. The report follows by itself: you can carry on."] }) : null, _jsxs("p", { children: ["The Admins see it with the page, your browser and its last errors. ", severity === 'blocks_work' ? 'They are alerted now.' : '', " You can follow its status in My bug reports."] }), _jsxs("p", { className: "akbr-actions", children: [_jsx("a", { className: buttonClass, href: mineHref, "data-testid": "bug-report-mine", children: "My bug reports" }), _jsx("button", { type: "button", className: primaryClass, onClick: () => dlg.current?.close(), children: "Close" })] })] })) : (_jsxs("form", { className: "akbr-stack", onSubmit: send, "data-testid": "bug-report-form", children: [_jsx("h2", { id: `${idp}-t`, children: "Report a bug" }), _jsx("p", { className: "akbr-muted", children: "This page, your browser and its recent errors are attached. Passwords and card fields are hidden in the picture." }), _jsxs("label", { className: "akbr-field", children: [_jsxs("span", { children: ["What happened? ", _jsx("b", { "aria-hidden": "true", children: "*" })] }), _jsx("textarea", { className: "akbr-input", required: true, minLength: MIN_HAPPENED, maxLength: 4000, rows: 4, value: happened, onChange: (e) => setHappened(e.target.value), "data-testid": "bug-report-happened", "data-guide": "bug-report-happened", placeholder: "What you did, what you saw (an error message, a wrong number, a button that does nothing)" }), _jsx("span", { className: "akbr-muted", children: happened.trim().length < MIN_HAPPENED ? `${MIN_HAPPENED - happened.trim().length} more characters` : 'Thank you' })] }), _jsxs("label", { className: "akbr-field", children: [_jsx("span", { children: "What did you expect?" }), _jsx("textarea", { className: "akbr-input", rows: 2, maxLength: 2000, value: expected, onChange: (e) => setExpected(e.target.value), "data-testid": "bug-report-expected" })] }), _jsxs("label", { className: "akbr-field", children: [_jsx("span", { children: "Steps to make it happen again (optional)" }), _jsx("textarea", { className: "akbr-input", rows: 3, maxLength: 4000, value: steps, onChange: (e) => setSteps(e.target.value), placeholder: '1. Open ...\n2. Press ...', "data-testid": "bug-report-steps" })] }), _jsxs("fieldset", { className: "akbr-field akbr-sev", "data-guide": "bug-report-severity", children: [_jsxs("legend", { children: ["How bad is it? ", _jsx("b", { "aria-hidden": "true", children: "*" })] }), SEVERITIES.map(([k, l]) => (_jsxs("label", { className: "akbr-sev__opt", children: [_jsx("input", { type: "radio", name: "severity", value: k, checked: severity === k, onChange: () => setSeverity(k), required: true, "data-testid": `bug-report-sev-${k}` }), " ", l] }, k)))] }), key && uploads ? _jsxs("div", { className: "akbr-field", children: [_jsx(MultiPhoto, { box: uploads, group: bugGroup(key), sender: BUG_SHOT, args: { group: key, kind: 'upload' }, label: `Pictures (${MAX_SHOTS} at most)`, hint: "Choose as many as you like at once, or paste one here.", max: MAX_SHOTS, maxMb: 5, buttonClass: buttonClass, chooseLabel: "Add pictures", testId: "bug-report-photos" }), canScreen ? _jsx("p", { className: "akbr-actions", children: _jsx("button", { type: "button", className: buttonClass, onClick: grabScreen, children: "Capture my screen" }) }) : null] }) : _jsxs("div", { className: "akbr-field", children: [_jsxs("span", { children: ["Pictures (", pics.length, " of ", MAX_SHOTS, ")"] }), _jsx("ul", { className: "akbr-pics", children: pics.map((p, i) => (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    _jsxs("li", { children: [_jsx("img", { src: p.url, alt: p.auto ? 'Picture of this page' : `Picture ${i + 1}` }), _jsx("button", { type: "button", className: buttonClass, onClick: () => drop(i), children: "Remove" })] }, p.url))) }), _jsxs("p", { className: "akbr-actions", children: [_jsxs("label", { className: buttonClass, children: ["Add a picture", _jsx("input", { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: true, hidden: true, onChange: (e) => { Array.from(e.target.files ?? []).forEach((f) => add(f)); e.target.value = ''; }, "data-testid": "bug-report-file" })] }), canScreen ? _jsx("button", { type: "button", className: buttonClass, onClick: grabScreen, children: "Capture my screen" }) : null, _jsx("span", { className: "akbr-muted", children: "or paste one here" })] })] }), error ? _jsx("p", { className: "akbr-err", role: "alert", "data-testid": "bug-report-error", children: error }) : null, _jsxs("p", { className: "akbr-actions", children: [_jsx("button", { type: "button", className: buttonClass, onClick: () => { cancel(); dlg.current?.close(); }, children: "Cancel" }), _jsx("a", { className: buttonClass, href: mineHref, children: "My bug reports" }), _jsx("button", { type: "submit", className: primaryClass, disabled: busy === 'send', "data-testid": "bug-report-send", "data-guide": "bug-report-send", children: busy === 'send' ? 'Sending…' : 'Send report' })] })] })) }), document.body) : null] }));
}

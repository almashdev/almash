import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Text, View } from 'react-native';
import { BUG_REPORT, BUG_SHOT, bugBody, bugGroup, bugQueue, bugSend } from "../../bug-report/queue.js";
import { MAX_SHOTS, MIN_HAPPENED, SEVERITIES } from "../../bug-report/logs.js";
import { Refused } from "../../uploads/core.js";
import { MultiPhoto } from './UploadParts';
import { Button, Field, H2, Note, P } from './ui';
import { space, type, useTheme } from './theme';
const post = async (send, args, shots) => {
    const r = await send(bugBody(args, shots));
    if (r.ok)
        return r.number ?? null;
    throw r.again ? new Error('busy') : new Refused(r.message);
};
/** The queue's save for the app: `finishers: { 'bug-report': bugReportFinisher(sendBug) }`, beside `'bug-shot': appSender({ url, getToken, field: 'shot' })`. */
export const bugReportFinisher = (send) => async (args, shots) => { await post(send, args, shots); };
/** For a route of the app's API that takes a form with `report` in it, as the website's does. */
export const sendBugForm = (url, getToken, headers = () => ({})) => async (report) => {
    const fd = new FormData();
    fd.append('report', JSON.stringify(report));
    try {
        const token = await getToken();
        const r = await fetch(url, { method: 'POST', body: fd, headers: { accept: 'application/json', ...headers(), ...(token ? { authorization: `Bearer ${token}` } : {}) } });
        const j = (await r.json().catch(() => null));
        if (r.ok && j?.ok)
            return { ok: true, number: j.data?.number };
        return { ok: false, message: j?.message ?? j?.error ?? 'The report was not sent. Try again.', again: r.status === 429 || r.status >= 500 };
    }
    catch (e) {
        return e instanceof Refused ? { ok: false, message: e.message } : { ok: false, message: 'No connection. Check your signal and try again.', again: true };
    }
};
const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
export function BugReport({ portal, page, send, uploads, context = {}, onMine, mineHref = '' }) {
    const { c, look } = useTheme();
    const [key, setKey] = useState(uuid);
    const [v, setV] = useState({ happened: '', expected: '', steps: '' });
    const [severity, setSeverity] = useState(null);
    const [busy, setBusy] = useState(false), [error, setError] = useState(null);
    const [sent, setSent] = useState(null);
    const box = bugQueue(uploads), group = bugGroup(key), short = MIN_HAPPENED - v.happened.trim().length;
    const go = async () => {
        if (short > 0)
            return setError(`Describe what happened in at least ${MIN_HAPPENED} characters.`);
        if (!severity)
            return setError('Choose how bad it is.');
        const how = box ? bugSend(box, group) : 'now';
        if (how === 'stuck')
            return setError('A picture was not sent. Retry it or remove it, then send the report.');
        setBusy(true);
        setError(null);
        const args = { ...v, severity, portal, page, group: key, logs: [], context: { ...context, capture: box?.group(group).length ? 'upload' : 'none' } };
        const done = (number, waits) => { setSent({ number, waits }); setV({ happened: '', expected: '', steps: '' }); setSeverity(null); setKey(uuid()); };
        const later = (say) => {
            const n = box?.unsent(group) ?? 0;
            if (box?.finishWhenSent({ group, kind: BUG_REPORT, args, label: 'Your bug report', href: mineHref }))
                done(null, Math.max(1, n));
            else
                setError(say);
        };
        try {
            if (how === 'later')
                later('Sign in again, then send the report.');
            else {
                const number = await post(send, args, box?.results(group) ?? []);
                box?.clear(group);
                done(number, 0);
            }
        }
        catch (e) {
            if (e instanceof Refused)
                setError(e.message);
            else
                later('The report was not sent (no connection). Try again.');
        }
        finally {
            setBusy(false);
        }
    };
    if (sent)
        return (_jsxs(View, { style: { gap: space.m }, children: [_jsx(H2, { children: sent.waits ? 'Thank you: your report is on its way' : sent.number ? `Thank you: ${sent.number} is sent` : 'Thank you: your report is sent' }), _jsx(P, { children: sent.waits ? 'It goes by itself as soon as its pictures and a connection are there. You can carry on.' : 'The Admins see it with the screen it is about.' }), onMine ? _jsx(Button, { title: "My bug reports", onPress: onMine }) : null, _jsx(Button, { kind: "quiet", title: "Report another", onPress: () => setSent(null) })] }));
    return (_jsxs(View, { style: { gap: space.m }, children: [_jsx(Field, { label: "What happened?", value: v.happened, onChangeText: (happened) => setV((x) => ({ ...x, happened })), multiline: true, maxLength: 4000, placeholder: "What you did and what you saw" }), _jsx(P, { quiet: true, children: short > 0 ? `${short} more characters` : 'Thank you' }), _jsx(Field, { label: "What did you expect?", value: v.expected, onChangeText: (expected) => setV((x) => ({ ...x, expected })), multiline: true, maxLength: 2000 }), _jsx(Field, { label: "Steps to make it happen again (optional)", value: v.steps, onChangeText: (steps) => setV((x) => ({ ...x, steps })), multiline: true, maxLength: 4000 }), _jsxs(View, { accessibilityRole: "radiogroup", accessibilityLabel: "How bad is it?", style: { gap: space.s }, children: [_jsx(Text, { style: [look.strong, { color: c.text2, fontSize: type.small }], children: "How bad is it?" }), SEVERITIES.map(([k, l]) => _jsx(Button, { title: l, label: severity === k ? `${l}, chosen` : l, kind: severity === k ? 'primary' : 'quiet', onPress: () => setSeverity(k) }, k))] }), box ? _jsx(MultiPhoto, { box: box, group: group, sender: BUG_SHOT, args: { group: key, kind: 'upload' }, label: `Pictures (${MAX_SHOTS} at most)`, hint: "Choose as many as you like at once.", max: MAX_SHOTS, maxMb: 5, camera: false, chooseLabel: "Add pictures" }) : null, error ? _jsx(Note, { kind: "bad", children: error }) : null, _jsx(Button, { title: "Send report", busy: busy, onPress: go })] }));
}

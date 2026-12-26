import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Column, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
// REQ-120: the same board on an Android Home Screen, in the parts Android widgets draw (no running clock there: the row and the
// label carry the time in words). Everything it uses is declared inside (home-ios.tsx says why).
export const HomeAndroid = (props, env) => {
    'widget';
    const look = JSON.parse(props.look);
    const b = (props.board ? JSON.parse(props.board) : null);
    const pics = JSON.parse(props.pics || '{}');
    const c = env.colorScheme === 'dark' ? look.dark : look.light;
    const TONE = { brand: c.brand, good: c.good, warn: c.warn, bad: c.bad, quiet: c.dim };
    const empty = props.state === 'out' ? { big: 'Sign in', small: 'to see your day here' }
        : props.state === 'in' ? { big: 'All clear', small: 'Nothing coming up' }
            : { big: `Open ${look.name}`, small: 'to show your day here' };
    const link = (path) => openURL(`${look.scheme}://${path.replace(/^\/+/, '')}`);
    const value = b ? b.lead.value : empty.big;
    return (_jsxs(Column, { modifiers: [fillMaxSize(), background(c.bg), paddingAll(14), link(b ? b.path : '/')], children: [_jsx(Text, { color: c.dim, maxLines: 1, style: { fontSize: 12, fontWeight: 'bold' }, children: b ? b.title : look.name }), _jsx(Text, { color: c.text, maxLines: 1, style: { fontSize: value.length > 7 ? 20 : 30, fontWeight: 'bold' }, children: value }), _jsx(Text, { color: b ? TONE[b.lead.tone] : c.dim, maxLines: 1, style: { fontSize: 14, fontWeight: 'bold' }, children: b ? b.lead.label : empty.small }), b ? _jsx(Spacer, { modifiers: [height(8)] }) : null, b ? b.rows.slice(0, 3).map((r, i) => (_jsxs(Row, { modifiers: [fillMaxWidth(), padding(0, 3, 0, 3), link(r.path)], children: [r.pic && pics[r.pic] ? _jsx(Image, { source: { uri: pics[r.pic] }, contentScale: "crop", contentDescription: null, modifiers: [size(30, 22), ...(env.colorScheme === 'dark' ? [background('#EDEDF0')] : []), cornerRadius(6)] }) : null, r.pic && pics[r.pic] ? _jsx(Spacer, { modifiers: [width(8)] }) : null, _jsx(Text, { color: r.tone === 'bad' ? c.bad : c.text, maxLines: 1, style: { fontSize: 12, fontWeight: 'bold' }, children: r.time }), _jsx(Spacer, { modifiers: [width(8)] }), _jsx(Text, { color: c.text, maxLines: 1, style: { fontSize: 12 }, children: r.title })] }, String(i)))) : null, b && !b.rows.length && b.nothing ? _jsx(Text, { color: c.dim, maxLines: 1, style: { fontSize: 12 }, children: b.nothing }) : null] }));
};

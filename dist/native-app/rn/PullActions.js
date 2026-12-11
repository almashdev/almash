import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
// Pull-down actions on a list (spec: pull-down-actions). One shared component; each list passes its actions.
// Short pull with a search field: search shows. Past the first threshold: refresh. Pull further and hold: the tray opens
// and the action under the thumb runs on release. Never when scrolled away from the top or inside a modal.
import { useRef, useState } from 'react';
import { Animated, FlatList, PanResponder, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { defaultPull, onRelease, pullPhase, resist, trayIndex } from '../pull-actions';
import { HIT, radius, space, type, useTheme } from './theme';
export function PullActionsList({ actions = [], onAction, onRefresh, hasSearch = false, onSearch, header, listRef, ...list }) {
    const { c, reduce } = useTheme();
    const top = useRef(true);
    const heldSince = useRef(null);
    const width = useRef(360);
    const y = useRef(new Animated.Value(0)).current;
    const [phase, setPhase] = useState('idle');
    const [slot, setSlot] = useState(-1);
    const cfg = { ...defaultPull, hasSearch, actions };
    const pan = useRef(PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => top.current && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (e, g) => {
            if (g.dy >= cfg.trayAt && heldSince.current === null)
                heldSince.current = Date.now();
            if (g.dy < cfg.trayAt)
                heldSince.current = null;
            const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
            const next = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
            setPhase((p) => { if (p !== next && next !== 'idle' && next !== 'pulling')
                Haptics.selectionAsync().catch(() => { }); return next; });
            if (next === 'tray')
                setSlot(trayIndex(e.nativeEvent.pageX, width.current, actions.length));
            y.setValue(reduce ? 0 : resist(g.dy));
        },
        onPanResponderRelease: (e, g) => {
            const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
            const now = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
            const r = onRelease(cfg, now, g.dy, e.nativeEvent.pageX, width.current);
            heldSince.current = null;
            setPhase('idle');
            setSlot(-1);
            Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start();
            if (r.kind === 'refresh')
                Promise.resolve(onRefresh()).catch(() => { });
            else if (r.kind === 'search')
                onSearch?.();
            else if (r.kind === 'action')
                onAction(r.id);
        }
    })).current;
    return (_jsxs(View, { style: { flex: 1 }, onLayout: (e) => { width.current = e.nativeEvent.layout.width; }, ...pan.panHandlers, children: [phase === 'tray' ? (_jsx(View, { accessibilityLiveRegion: "polite", style: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', gap: space.s, padding: space.m }, children: actions.map((a, i) => (_jsx(View, { style: { flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: radius.inner, backgroundColor: i === slot ? c.ink : c.surface }, children: _jsx(Text, { numberOfLines: 1, style: { color: i === slot ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }, children: a.label }) }, a.id))) })) : phase === 'refresh' ? (_jsx(Text, { style: { position: 'absolute', top: space.s, alignSelf: 'center', color: c.text2, fontSize: type.small }, children: "Release to refresh" })) : null, _jsx(Animated.View, { style: { flex: 1, transform: [{ translateY: y }] }, children: _jsx(FlatList, { ref: listRef, ...list, ListHeaderComponent: header ? _jsx(_Fragment, { children: header }) : list.ListHeaderComponent, onScroll: (e) => { top.current = e.nativeEvent.contentOffset.y <= 0; }, scrollEventThrottle: 16 }) })] }));
}

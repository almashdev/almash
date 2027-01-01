// The portal shell: one app, several portals (customer, partner, staff roles, Admin). The signed-in person's roles
// decide which portals appear; a person with more than one switches without signing out. Tabs are per portal.
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HIT, space, type, useTheme } from './theme';
import { Pressy } from './ui';
import { ScreenGuard } from './problem';
import { useLayout } from './layout';
import { BarFrame } from './bar';
import { BarCtx } from './bar-head';
import { TabIcon, type TabIconName } from './TabIcon';
export type { TabIconName };
import { resolveOpen, type OpenTarget } from '../portal-open';

export type PortalTab = { id: string; label: string; badge?: number; icon?: TabIconName; render: () => ReactNode };
export type Portal = { id: string; label: string; role: string; tabs: PortalTab[] };

/** Portals the roles may open, in the order given. Pure, exported for tests. */
export function visiblePortals(all: Portal[], roles: string[]): Portal[] {
  return all.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'public'));
}

/** A tab draws as its own component: its hooks are its own (called in the shell, another tab's hooks would close the app), and an error stays in the tab. */
const TabBody = ({ render }: { render: () => ReactNode }) => render();

type Edges = { left: number; right: number; bottom: number };
const NONE: Edges = { left: 0, right: 0, bottom: 0 };

/** With the bar on (bar.tsx, BarProvider) each tab has its own bar at the top and the names of the portals are a button in it (`portals` in the brand's map).
 *  `open` switches to a portal and tab from outside (a tapped push alert): set a new `n` each time. `edges` are the phone's safe
 *  area: with it the shell reaches the screen's edges, so the bar's colour does too, and only its buttons and the page stay inside. Without it the whole shell stays inside. */
export function PortalShell({ portals, roles, open, edges }: { portals: Portal[]; roles: string[]; open?: OpenTarget; edges?: Edges }) {
  const { c } = useTheme();
  const bar = !!useContext(BarCtx);
  const shown = visiblePortals(portals, roles);
  const [pid, setPid] = useState(shown[0]?.id ?? '');
  const portal = shown.find((p) => p.id === pid) ?? shown[0];
  const [tid, setTid] = useState('');
  const { width, height, cls } = useLayout();
  const side = cls !== 'compact' && width > height; // wide and low (an open iPhone Duo, an iPad on its side): the tabs stand at the left
  useEffect(() => {
    const r = open ? resolveOpen(shown, open) : null;
    if (r) { setPid(r.pid); setTid(r.tid); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.n]);
  if (!portal) return null;
  const inset = edges ?? NONE;
  const tab = portal.tabs.find((t) => t.id === tid) ?? portal.tabs[0];
  const swap = shown.length > 1 ? { label: `Switch portal, now ${portal.label}`, items: shown.map((p) => ({ label: p.label, on: p.id === portal.id, onPress: () => { setPid(p.id); setTid(''); } })) } : null;
  // Clear of the clock, the Dynamic Island and the home bar. SafeAreaView pads only what it overlaps, so an app that already keeps clear gets nothing twice.
  return (
    <SafeAreaView edges={[...(bar ? [] : ['top' as const]), ...(edges ? [] : ['left' as const, 'right' as const])]} style={{ flex: 1, backgroundColor: c.bg }}>
      {shown.length > 1 && !bar ? (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.s, padding: space.s, paddingLeft: space.s + inset.left, paddingRight: space.s + inset.right }}>
          {shown.map((p) => (
            <Pressy key={p.id} role="tab" label={p.label} selected={p.id === portal.id} onPress={() => { setPid(p.id); setTid(''); }}>
              <Text style={{ color: p.id === portal.id ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }}>{p.label}</Text>
            </Pressy>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ flex: 1, flexDirection: side ? 'row-reverse' : 'column' }}>
      <View style={{ flex: 1, paddingLeft: side ? 0 : inset.left, paddingRight: inset.right, paddingBottom: side ? inset.bottom : 0 }}>{tab ? <BarFrame key={`${portal.id}:${tab.id}`} at={{ tab: `${portal.id}:${tab.id}` }} title={tab.label} extra={{ portals: swap }}><ScreenGuard key={`${portal.id}:${tab.id}`}><TabBody render={tab.render} /></ScreenGuard></BarFrame> : null}</View>
      <SafeAreaView edges={[...(side && bar ? ['top' as const] : []), ...(edges ? [] : ['bottom' as const])]} accessibilityRole="tablist" style={{ ...(side ? { paddingTop: space.m } : {}), flexDirection: side ? 'column' : 'row', width: side ? 120 + inset.left : undefined, paddingLeft: inset.left, paddingRight: side ? 0 : inset.right, paddingBottom: inset.bottom, borderTopWidth: side ? 0 : 1, borderRightWidth: side ? 1 : 0, borderColor: c.line, backgroundColor: c.card }}>
        {portal.tabs.map((t) => (
          <Pressy key={t.id} role="tab" label={t.badge ? `${t.label}, ${t.badge}` : t.label} selected={t.id === tab?.id} onPress={() => setTid(t.id)} style={side ? undefined : { flex: 1 }}>
            <View style={{ minHeight: HIT + 8, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: t.icon ? space.xs : 0 }}>
              {t.icon ? <TabIcon name={t.icon} color={t.id === tab?.id ? c.ink : c.text2} /> : null}
              <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={{ textAlign: 'center', color: t.id === tab?.id ? c.ink : c.text2, fontSize: type.small, fontWeight: t.id === tab?.id ? '700' : '500' }}>{t.label}{t.badge ? ` (${t.badge})` : ''}</Text>
            </View>
          </Pressy>
        ))}
      </SafeAreaView>
      </View>
    </SafeAreaView>
  );
}

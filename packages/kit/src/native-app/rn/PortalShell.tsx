// The portal shell: one app, several portals (customer, partner, staff roles, Admin). The signed-in person's roles
// decide which portals appear; a person with more than one switches without signing out. Tabs are per portal.
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HIT, space, type, useTheme } from './theme';
import { Pressy } from './ui';
import { ScreenGuard } from './problem';
import { useLayout } from './layout';
import { resolveOpen, type OpenTarget } from '../portal-open';

export type PortalTab = { id: string; label: string; badge?: number; render: () => ReactNode };
export type Portal = { id: string; label: string; role: string; tabs: PortalTab[] };

/** Portals the roles may open, in the order given. Pure, exported for tests. */
export function visiblePortals(all: Portal[], roles: string[]): Portal[] {
  return all.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'public'));
}

/** A tab draws as its own component: its hooks are its own (called in the shell, another tab's hooks would close the app), and an error stays in the tab. */
const TabBody = ({ render }: { render: () => ReactNode }) => render();

/** `open` switches to a portal and tab from outside (a tapped push alert): set a new `n` each time. */
export function PortalShell({ portals, roles, open }: { portals: Portal[]; roles: string[]; open?: OpenTarget }) {
  const { c } = useTheme();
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
  const tab = portal.tabs.find((t) => t.id === tid) ?? portal.tabs[0];
  // Clear of the clock, the Dynamic Island and the home bar. SafeAreaView pads only what it overlaps, so an app that already keeps clear gets nothing twice.
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
      {shown.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.s, padding: space.s }}>
          {shown.map((p) => (
            <Pressy key={p.id} role="tab" label={p.label} onPress={() => { setPid(p.id); setTid(''); }}>
              <Text style={{ color: p.id === portal.id ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }}>{p.label}</Text>
            </Pressy>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ flex: 1, flexDirection: side ? 'row-reverse' : 'column' }}>
      <View style={{ flex: 1 }}>{tab ? <ScreenGuard key={`${portal.id}:${tab.id}`}><TabBody render={tab.render} /></ScreenGuard> : null}</View>
      <SafeAreaView edges={['bottom']} accessibilityRole="tablist" style={{ flexDirection: side ? 'column' : 'row', width: side ? 120 : undefined, borderTopWidth: side ? 0 : 1, borderRightWidth: side ? 1 : 0, borderColor: c.line, backgroundColor: c.card }}>
        {portal.tabs.map((t) => (
          <Pressy key={t.id} role="tab" label={t.label} onPress={() => setTid(t.id)} style={side ? undefined : { flex: 1 }}>
            <View style={{ minHeight: HIT + 8, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={{ textAlign: 'center', color: t.id === tab?.id ? c.ink : c.text2, fontSize: type.small, fontWeight: t.id === tab?.id ? '700' : '500' }}>{t.label}{t.badge ? ` (${t.badge})` : ''}</Text>
            </View>
          </Pressy>
        ))}
      </SafeAreaView>
      </View>
    </SafeAreaView>
  );
}

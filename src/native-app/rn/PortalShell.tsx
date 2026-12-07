// The portal shell: one app, several portals (customer, partner, staff roles, Admin). The signed-in person's roles
// decide which portals appear; a person with more than one switches without signing out. Tabs are per portal.
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { HIT, space, type, useTheme } from './theme';
import { Pressy } from './ui';

export type PortalTab = { id: string; label: string; badge?: number; render: () => ReactNode };
export type Portal = { id: string; label: string; role: string; tabs: PortalTab[] };

/** Portals the roles may open, in the order given. Pure, exported for tests. */
export function visiblePortals(all: Portal[], roles: string[]): Portal[] {
  return all.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'public'));
}

export function PortalShell({ portals, roles }: { portals: Portal[]; roles: string[] }) {
  const { c } = useTheme();
  const shown = visiblePortals(portals, roles);
  const [pid, setPid] = useState(shown[0]?.id ?? '');
  const portal = shown.find((p) => p.id === pid) ?? shown[0];
  const [tid, setTid] = useState('');
  if (!portal) return null;
  const tab = portal.tabs.find((t) => t.id === tid) ?? portal.tabs[0];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {shown.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: space.s, padding: space.s }}>
          {shown.map((p) => (
            <Pressy key={p.id} role="tab" label={p.label} onPress={() => { setPid(p.id); setTid(''); }}>
              <Text style={{ color: p.id === portal.id ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }}>{p.label}</Text>
            </Pressy>
          ))}
        </View>
      ) : null}
      <View style={{ flex: 1 }}>{tab?.render()}</View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
        {portal.tabs.map((t) => (
          <Pressy key={t.id} role="tab" label={t.label} onPress={() => setTid(t.id)} style={{ flex: 1 }}>
            <View style={{ minHeight: HIT + 8, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: t.id === tab?.id ? c.ink : c.text2, fontSize: type.small, fontWeight: t.id === tab?.id ? '700' : '500' }}>{t.label}{t.badge ? ` (${t.badge})` : ''}</Text>
            </View>
          </Pressy>
        ))}
      </View>
    </View>
  );
}

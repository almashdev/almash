// The filters of one list in a brand app (REQ-125): a row of categories, the filters in use, and a sheet with the rest. The
// same filters, words and address as the site (../../browse/logic.ts); the screen reads the server again when the state changes.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { change, choose, chosen, cleared, count, inUse, isOn, live, OPEN, toggle, untoldLine, type BrowseState, type Choice, type Filter } from '../../browse/logic';
import { HIT, radius, space, type, useTheme } from './theme';
import { Button, Field, Sheet } from './ui';

const withCount = (o: Choice) => (o.n === undefined ? o.label : `${o.label} (${o.n.toLocaleString('en-CA')})`);

function Choices({ name, options, on, onPick }: { name: string; options: Choice[]; on: string[]; onPick: (v: string) => void }) {
  const { c } = useTheme();
  return (<ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} accessibilityLabel={name} contentContainerStyle={{ gap: space.s, paddingRight: space.l }}>
    {options.map((o) => { const sel = on.includes(o.value); return (
      <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={() => onPick(o.value)} style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: radius.outer, borderWidth: 1, borderColor: sel ? c.ink : c.line, backgroundColor: sel ? c.ink : c.card }}>
        <Text style={{ color: sel ? c.onInk : c.text, fontSize: 15, fontWeight: sel ? '700' : '500' }}>{withCount(o)}</Text>
      </Pressable>); })}
  </ScrollView>);
}
function Tickable({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (<Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: HIT }}>
    <View style={{ width: 24, height: 24, borderWidth: 2, borderColor: on ? c.ink : c.text2, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Text style={{ color: c.onInk, fontWeight: '700' }}>✓</Text> : null}</View>
    <Text style={{ flex: 1, color: c.text, fontSize: 15 }}>{label}</Text></Pressable>);
}
/** A field that applies when typing is done. */
function Typed({ label, value, onDone, digits }: { label: string; value: string; onDone: (v: string) => void; digits?: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { const t = v.trim(); if (t !== value) onDone(t); };
  return <View style={{ flex: 1 }}><Field label={label} value={v} onChangeText={(t) => setV(digits ? t.replace(/\D/g, '').slice(0, 6) : t)} onBlur={done} onSubmitEditing={done} returnKeyType="done" {...(digits ? { keyboardType: 'number-pad' as const, inputMode: 'numeric' as const } : {})} /></View>;
}

export interface BrowseFiltersProps {
  filters: Filter[]; state: BrowseState; onState: (s: BrowseState) => void; sorts: Choice[]; total: number; busy?: boolean; noun: [string, string]; note?: string;
  /** the brand's own date picker for a dates filter: first day or last day */ date: (p: { label: string; value: string; min?: string; onChange: (v: string) => void }) => ReactNode;
}
export function BrowseFilters({ filters, state, onState, sorts, total, busy = false, noun, note, date }: BrowseFiltersProps) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false), [all, setAll] = useState<string[]>([]);
  const lead = filters.find((f): f is Extract<Filter, { kind: 'one' }> => f.kind === 'one' && !!f.lead), rest = filters.filter((f) => f !== lead), used = inUse(rest, state);
  const set = (patch: Record<string, string>) => onState(change(state, patch));
  const head = (t: string) => <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{t}</Text>;
  const untold = (f: Filter) => (!('untold' in f) || !f.untold ? null : isOn(f, state)
    ? <Tickable label={untoldLine(f.untold, true)} on={chosen(state, OPEN).includes(f.key)} onPress={() => onState(toggle(state, OPEN, f.key))} />
    : <Text style={{ color: c.text2, fontSize: type.small }}>{untoldLine(f.untold, false)}</Text>);
  const field = (f: Filter) => {
    if (f.kind === 'text') return <View key={f.key} style={{ flexDirection: 'row' }}><Typed label={f.label} value={state[f.key] ?? ''} onDone={(v) => set({ [f.key]: v })} /></View>;
    if (f.kind === 'flag') return <Tickable key={f.key} label={f.n === undefined ? f.label : `${f.label} (${f.n.toLocaleString('en-CA')})`} on={state[f.key] === '1'} onPress={() => set({ [f.key]: state[f.key] === '1' ? '' : '1' })} />;
    if (f.kind === 'one') { const on = state[f.key] ?? '', o = live(f.options, chosen(state, f.key)); return <View key={f.key} style={{ gap: space.s }}>{head(f.label)}<Choices name={f.label} options={[{ value: '', label: f.any }, ...o]} on={[on]} onPick={(v) => onState(choose(f, state, v))} />{untold(f)}</View>; }
    if (f.kind === 'many') {
      const on = chosen(state, f.key), o = live(f.options, on), whole = all.includes(f.key);
      if (!o.length) return null;
      return (<View key={f.key} style={{ gap: space.xs }}>{head(f.label)}{o.filter((x, i) => whole || i < 7 || on.includes(x.value)).map((x) => <Tickable key={x.value} label={withCount(x)} on={on.includes(x.value)} onPress={() => onState(toggle(state, f.key, x.value))} />)}
        {o.length > 7 ? <Button kind="quiet" title={whole ? 'Show fewer' : `Show all ${o.length}`} onPress={() => setAll(whole ? all.filter((k) => k !== f.key) : [...all, f.key])} /> : null}{untold(f)}</View>);
    }
    const [a, b] = f.keys;
    return (<View key={f.key} style={{ gap: space.s }}>{head(f.label)}<View style={{ flexDirection: 'row', gap: space.m }}>
      {f.kind === 'dates' ? <>{date({ label: f.labels[0], value: state[a] ?? '', min: f.min, onChange: (v) => set((state[b] ?? '') <= v ? { [a]: v, [b]: '' } : { [a]: v }) })}{date({ label: f.labels[1], value: state[b] ?? '', min: state[a] || f.min, onChange: (v) => set({ [b]: v }) })}</>
        : <><Typed digits label={f.labels[0]} value={state[a] ?? ''} onDone={(v) => set({ [a]: v })} /><Typed digits label={f.labels[1]} value={state[b] ?? ''} onDone={(v) => set({ [b]: v })} /></>}
    </View>{f.hint ? <Text style={{ color: c.text2, fontSize: type.small }}>{f.hint}</Text> : null}{untold(f)}</View>);
  };
  const clear = () => onState(lead && state[lead.key] ? change(cleared(state), { [lead.key]: state[lead.key] }) : cleared(state));
  return (
    <View style={{ gap: space.m }}>
      {lead ? <Choices name={lead.label} options={[{ value: '', label: lead.any }, ...live(lead.options, chosen(state, lead.key))]} on={[state[lead.key] ?? '']} onPick={(v) => onState(choose(lead, state, v))} /> : null}
      <Button kind="quiet" title={used.length ? `Filters and order (${used.length})` : 'Filters and order'} onPress={() => setOpen(true)} />
      {used.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{used.map((u) => (
        <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={`Remove ${u.label}`} onPress={() => onState(u.next)} style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.outer, backgroundColor: c.surface, maxWidth: '100%' }}><Text style={{ color: c.text, fontSize: 14 }}>{`${u.label}  ×`}</Text></Pressable>))}</View> : null}
      <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{busy ? 'Looking' : count(total, noun)}{note && !busy ? <Text style={{ color: c.text2, fontWeight: '400' }}>{` ${note}`}</Text> : null}</Text>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters and order">
        <View style={{ gap: space.s }}>{head('Order')}<Choices name="Order" options={sorts} on={[state.sort ?? '']} onPick={(v) => set({ sort: v })} /></View>
        {rest.map(field)}
        {used.length ? <Button kind="quiet" title="Clear filters" onPress={clear} /> : null}
        <Button title={busy ? 'Looking' : `Show ${count(total, noun)}`} onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

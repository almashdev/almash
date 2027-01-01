import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MONTHS, dayWords, iso, moveMonth, readDay, weeksOf } from '../month-days';
import { Button, Field, Sheet } from './ui';
import { HIT, space, type, useTheme } from './theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A date is picked from a calendar, like on the website. A day far away (a birthday) can still be typed. */
export function DateField({ label, value, set, required }: { label: string; value: string; set: (v: string) => void; required?: boolean }) {
  const { c, look } = useTheme();
  const now = new Date(), today: [number, number, number] = [now.getFullYear(), now.getMonth() + 1, now.getDate()], day = readDay(value);
  const [open, setOpen] = useState(false), [typed, setTyped] = useState('');
  const [[y, m], show] = useState<[number, number]>([today[0], today[1]]);
  const start = () => { const [a, b] = day ?? today; show([a, b]); setTyped(''); setOpen(true); };
  const pick = (v: string) => { set(v); setOpen(false); };
  const arrow = (name: string, sign: string, by: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => show(moveMonth(y, m, by))} style={{ minWidth: HIT, minHeight: HIT, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.text, fontSize: 22 }}>{sign}</Text></Pressable>);
  return (
    <View style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{label}</Text>
      <Button kind="quiet" title={value ? dayWords(value) : 'Choose a date'} label={`${label}: ${value ? dayWords(value) : 'choose a date'}`} onPress={start} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {arrow('A year earlier', '«', -12)}{arrow('Month before', '‹', -1)}
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', color: c.text, fontSize: type.body, fontWeight: '600' }}>{MONTHS[m - 1]} {y}</Text>
          {arrow('Next month', '›', 1)}{arrow('A year later', '»', 12)}
        </View>
        <View>
          <View style={{ flexDirection: 'row' }}>{DAYS.map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', color: c.text2, fontSize: type.small }}>{d}</Text>)}</View>
          {weeksOf(y, m).map((w, i) => <View key={i} style={{ flexDirection: 'row' }}>{w.map((d, j) => {
            if (!d) return <View key={j} style={{ flex: 1 }} />;
            const v = iso(y, m, d), on = v === value, isToday = v === iso(...today);
            return (
              <Pressable key={j} accessibilityRole="button" accessibilityLabel={dayWords(v)} accessibilityState={{ selected: on }} onPress={() => pick(v)}
                style={{ flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: look.inner, borderWidth: 1, borderColor: isToday ? c.text2 : 'transparent', backgroundColor: on ? c.ink : 'transparent' }}>
                <Text style={{ color: on ? c.onInk : c.text, fontSize: type.body, fontWeight: on || isToday ? '700' : '400' }}>{d}</Text></Pressable>);
          })}</View>)}
        </View>
        <Field label="Or type it (2027-01-31)" value={typed} onChangeText={(t) => { setTyped(t); const d = readDay(t); if (d) show([d[0], d[1]]); }} autoCorrect={false} keyboardType="numbers-and-punctuation"
          error={typed.trim().length >= 10 && !readDay(typed) ? 'That is not a date. Write the year, month and day.' : undefined} />
        {readDay(typed) ? <Button title={`Take ${dayWords(typed.trim())}`} onPress={() => pick(typed.trim())} /> : null}
        {value && !required ? <Button kind="quiet" title="No date" onPress={() => pick('')} /> : null}
      </Sheet>
    </View>);
}

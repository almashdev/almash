import { useState } from 'react';
import { Alert, Clipboard, Image, Switch, Text, View } from 'react-native';
import type { Act, Block, Field as F, Tone } from '../view';
import { Badge, Button, Card, Empty, Field, H1, H2, Note, P, Photo, Reveal, Row } from './ui';
import { radius, space, type, useTheme } from './theme';
import { isPicked, sizeText } from '../files-logic';
import { pickFile } from './files';
import { VisitorMap } from './VisitorMap';
import { drawMarketing } from './Marketing';

/** Copies a value exactly (an amount, an address). React Native's own Clipboard, so no extra package. */
function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return <Button kind="quiet" title={done ? 'Copied' : 'Copy'} onPress={() => { Clipboard.setString(value); setDone(true); setTimeout(() => setDone(false), 2000); }} />;
}
/** A QR code from its module rows, drawn with plain views on white (scanners need the light border). */
function QrBlock({ rows, alt }: { rows: string[]; alt: string }) {
  const cell = Math.max(2, Math.floor(176 / Math.max(rows.length, 1)));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={alt} style={{ alignSelf: 'flex-start', backgroundColor: '#FFFFFF', padding: cell * 2, borderRadius: 8 }}>
      {rows.map((r, y) => <View key={y} style={{ flexDirection: 'row' }}>{[...r].map((m, x) => <View key={x} style={{ width: cell, height: cell, backgroundColor: m === '1' ? '#000000' : '#FFFFFF' }} />)}</View>)}
    </View>
  );
}
export type Run = (a: Act, values?: Record<string, unknown>) => Promise<{ ok: boolean; message?: string }>;
/** A PDF (or other file) from the phone's document picker, checked for size and type before it is kept in the form. */
function FileField({ f, value, set }: { f: Extract<F, { kind: 'file' }>; value: unknown; set: (v: unknown) => void }) {
  const { c } = useTheme();
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async () => {
    const r = await pickFile(f.accept, f.maxBytes);
    if (!r) return;
    if ('problem' in r) { setProblem(r.problem); return; }
    setProblem(null); set(r.file);
  };
  return (
    <View style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
      {isPicked(value) ? <Text style={{ color: c.text, fontSize: type.body }}>{value.name}, {sizeText(value.size)}</Text> : f.hint ? <Text style={{ color: c.text2, fontSize: type.small }}>{f.hint}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Button kind="quiet" title={isPicked(value) ? 'Choose another file' : f.accept === 'application/pdf' ? 'Choose a PDF' : 'Choose a file'} onPress={choose} />
        {isPicked(value) ? <Button kind="quiet" title="Remove" onPress={() => set('')} /> : null}
      </View>
      {problem ? <Note kind="bad">{problem}</Note> : null}
    </View>);
}
const tone = (t?: Tone): 'accent' | 'ok' | 'warn' | 'bad' => t ?? 'accent';

function FormBlock({ b, run, busy }: { b: Extract<Block, { t: 'form' }>; run: Run; busy: boolean }) {
  const [v, setV] = useState<Record<string, unknown>>(() => Object.fromEntries(b.fields.map((f) => [f.id, f.kind === 'switch' ? !!f.value : (f as { value?: string }).value ?? ''])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { c } = useTheme();
  const missing = b.fields.filter((f) => 'required' in f && f.required && !String(v[f.id] ?? '').trim()).map((f) => f.label);
  const send = async () => {
    const r = await run(b.submit, v);
    // a file that went up is not sent twice; everything typed stays
    if (r.ok) setV((x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, isPicked(y) ? '' : y])));
    setMsg(r.message ? { ok: r.ok, text: r.message } : null);
  };
  const one = (f: F) => {
    if (f.kind === 'file') return <FileField key={f.id} f={f} value={v[f.id]} set={(x) => setV({ ...v, [f.id]: x })} />;
    if (f.kind === 'switch') return <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{f.label}</Text><Switch value={!!v[f.id]} onValueChange={(x) => setV({ ...v, [f.id]: x })} accessibilityLabel={f.label} /></View>;
    if (f.kind === 'select') return (
      <View key={f.id} style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{f.options.map((o) => <Button key={o.value} kind={v[f.id] === o.value ? 'primary' : 'quiet'} title={o.label} onPress={() => setV({ ...v, [f.id]: o.value })} />)}</View></View>);
    const k = f.kind;
    return <Field key={f.id} label={f.label} value={String(v[f.id] ?? '')} onChangeText={(x) => setV({ ...v, [f.id]: x })} multiline={k === 'long'} numberOfLines={k === 'long' ? 4 : 1}
      keyboardType={k === 'email' ? 'email-address' : k === 'number' || k === 'code' ? 'number-pad' : 'default'} autoCapitalize={k === 'email' || k === 'password' || k === 'code' ? 'none' : 'sentences'} secureTextEntry={k === 'password'}
      placeholder={k === 'date' ? 'YYYY-MM-DD' : 'hint' in f ? f.hint : undefined} />;
  };
  return (
    <View style={{ gap: space.m }}>
      {b.fields.map(one)}
      {missing.length ? <Text style={{ color: c.text2, fontSize: type.small }}>Still needed: {missing.join(', ')}</Text> : null}
      <Button title={b.submit.label} onPress={send} busy={busy} disabled={missing.length > 0} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
    </View>
  );
}

/** Draws a list of view blocks with the app's own components. `go` opens a route, `run` sends a write. */
export function Blocks({ blocks, go, run, busy }: { blocks: Block[]; go: (to: string) => void; run: Run; busy: boolean }) {
  const { c } = useTheme();
  const draw = (b: Block, i: number): React.ReactNode => {
    switch (b.t) {
      case 'h1': return <H1 key={i}>{b.text}</H1>;
      case 'h2': return <H2 key={i}>{b.text}</H2>;
      case 'h3': return <Text key={i} accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{b.text}</Text>;
      case 'p': return <P key={i}>{b.text}</P>;
      case 'quiet': return <P key={i} quiet>{b.text}</P>;
      case 'note': return <Note key={i} kind={b.tone === 'accent' ? 'ok' : b.tone}>{b.text}</Note>;
      case 'badges': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x, j) => <Badge key={j} kind={tone(x.tone)}>{x.text}</Badge>)}</View>;
      case 'kv': return <View key={i} style={{ gap: space.xs }}>{b.rows.map(([k, v], j) => <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text2, fontSize: type.small, flexShrink: 1 }}>{k}</Text><Text style={{ color: c.text, fontSize: type.body, flexShrink: 2, textAlign: 'right' }}>{v}</Text></View>)}</View>;
      case 'list': return (
        <View key={i}>{b.title ? <H2>{b.title}</H2> : null}
          {b.items.length ? b.items.map((x) => (
            <Row key={x.id} title={x.title} detail={x.detail} trailing={x.badge ? x.badge.text : x.trailing} onPress={x.to ? () => go(x.to!) : undefined} />)) : <Empty title={b.empty ?? 'Nothing here yet'} />}
        </View>);
      case 'image': return b.fit === 'contain'
        ? <View key={i} style={{ aspectRatio: b.ratio ?? 4 / 3, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }}><Image source={{ uri: b.src }} accessibilityLabel={b.alt} style={{ flex: 1 }} resizeMode="contain" /></View>
        : <Photo key={i} uri={b.src} alt={b.alt} ratio={b.ratio} />;
      case 'button': return <Button key={i} title={b.label} kind={b.kind === 'quiet' ? 'quiet' : 'primary'} onPress={() => (b.act ? run(b.act) : b.to ? go(b.to) : undefined)} busy={busy && !!b.act} />;
      case 'form': return <FormBlock key={i} b={b} run={run} busy={busy} />;
      case 'card': return <Reveal key={i} i={i}><Card onPress={b.to ? () => go(b.to!) : undefined}>{b.blocks.map(draw)}</Card></Reveal>;
      case 'chips': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x) => <Button key={x.to} kind={x.on ? 'primary' : 'quiet'} title={x.label} onPress={() => go(x.to)} />)}</View>;
      case 'steps': return <View key={i} style={{ gap: space.m }}>{b.items.map((x, j) => <Card key={j}><Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700' }}>{String(j + 1).padStart(2, '0')}</Text><Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{x.title}</Text><P quiet>{x.text}</P></Card>)}</View>;
      case 'stats': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((x, j) => <Card key={j}><Text style={{ color: x.tone ? c[x.tone === 'accent' ? 'ink' : x.tone] : c.text, fontSize: type.h2, fontWeight: '700' }}>{x.value}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{x.label}</Text></Card>)}</View>;
      case 'faq': return <View key={i} style={{ gap: space.m }}>{b.items.map((x, j) => <Card key={j}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{x.q}</Text><P quiet>{x.a}</P></Card>)}</View>;
      case 'code': return <Card key={i}><Text selectable style={{ color: c.text, fontFamily: 'Courier', fontSize: type.small }}>{b.text}</Text>{b.copy ? <CopyButton value={b.text} /> : null}</Card>;
      case 'map': return <VisitorMap key={i} b={b} />;
      case 'hero': case 'showcase': case 'marquee': case 'places': case 'timeline': case 'footer': return drawMarketing(b, i, go);
      case 'qr': return <QrBlock key={i} rows={b.rows} alt={b.alt} />;
    }
  };
  return <View style={{ gap: space.m }}>{blocks.map(draw)}</View>;
}
export const confirmAct = (a: Act): Promise<boolean> => (a.confirm ? new Promise((res) => Alert.alert(a.label, a.confirm, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: a.label, style: a.kind === 'danger' ? 'destructive' : 'default', onPress: () => res(true) }])) : Promise.resolve(true));

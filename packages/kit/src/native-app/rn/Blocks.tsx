import { Fragment, useEffect, useState } from 'react';
import { Alert, Clipboard, Image, Linking, Text, useWindowDimensions, View } from 'react-native';
import { trackLine, type Act, type Block, type Field as F, type Tone } from '../view';
import { Badge, Button, Card, Empty, Field, H1, H2, Note, P, Photo, Reveal, Row, Sheet, Toggle } from './ui';
import { radius, space, type, useTheme } from './theme';
import { isPicked, sizeText } from '../files-logic';
import { pickFile } from './files';
import { LiveMap } from './LiveMap';
import { VisitorMap } from './VisitorMap';
import { drawMarketing } from './Marketing';
import { Done } from './Done';
import { DateField } from './DateField';
import { FormVoice } from './voice-slot';
import { useSavedFields } from './useSavedFields';
import { afterSent } from '../fields-saved';
import { blockKeys, onlyList } from '../block-keys';
import { foldRows } from '../form-rows';
import { fit } from '../../select/match';
import { linkParts } from '../../links/parts';
import { buttonRows, iconFor, LARGE_TEXT } from '../look';
import { isIcon, TabIcon } from './TabIcon';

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
/** Web addresses in a note or a message open in the browser. */
const linked = (text: string) => { const parts = linkParts(text); return parts.some((p) => p.href) ? parts.map((p, i) => (p.href ? <Text key={i} accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(p.href!)}>{p.text}</Text> : p.text)) : text; };
/** What a brand app registers for a `custom` block: its own React component for that key. */
export type CustomBlocks = Record<string, (props: Record<string, unknown>, ctx: { go: (to: string) => void; run: Run; busy: boolean }) => React.ReactNode>;
const eyebrowOf = (text: string, color: string) => <Text style={{ color, fontSize: type.small, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{text}</Text>;
export type Run = (a: Act, values?: Record<string, unknown>) => Promise<{ ok: boolean; message?: string; /** the page was read again after the send */ read?: boolean }>;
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
/** More options than this are one button that opens a list: 48 half hours as buttons fill three screens. */
export const LONG_SELECT = 5;
function LongSelect({ f, value, set }: { f: Extract<F, { kind: 'select' }>; value: unknown; set: (v: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false), [find, setFind] = useState('');
  const chosen = f.options.find((o) => o.value === value), close = () => { setOpen(false); setFind(''); };
  const shown = fit(f.options, find, (o) => o.label);
  return (
    <View style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
      <Button kind="quiet" title={chosen?.label ?? 'Choose'} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={close} title={f.label}>
        <Field label="Search" value={find} onChangeText={setFind} autoCorrect={false} returnKeyType="search" />
        {shown.map((o) => <Button key={o.value} kind={o.value === value ? 'primary' : 'quiet'} title={o.label} onPress={() => { set(o.value); close(); }} />)}
        {shown.length ? null : <Text style={{ color: c.text2, fontSize: type.body }}>Nothing fits. Try another word.</Text>}
      </Sheet>
    </View>);
}
const tone = (t?: Tone): 'plain' | Tone => t ?? 'plain';
/** The colour of a row's last words: a badge says late or paid, any other word stays grey. */
const rowTone = (t?: Tone) => (t && t !== 'accent' ? t : undefined);

function FormBlock({ b, run, busy }: { b: Extract<Block, { t: 'form' }>; run: Run; busy: boolean }) {
  const saved: Record<string, unknown> = Object.fromEntries(b.fields.map((f) => [f.id, f.kind === 'switch' ? !!f.value : (f as { value?: string }).value ?? '']));
  const [v, setV] = useState(saved);
  const [sent, setSent] = useState<Record<string, unknown> | null>(null);
  const [more, setMore] = useState<number[]>([]);   // rows opened by hand, for each set of rows
  useSavedFields(saved, setV);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per send, with the page that came back
  useEffect(() => { if (sent) { setV((x) => afterSent(sent, saved, x)); setMore([]); } }, [sent]);
  const { hidden, after } = foldRows(b.repeat ?? [], more, saved, v);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { c } = useTheme();
  const missing = b.fields.filter((f) => 'required' in f && f.required && !String(v[f.id] ?? '').trim()).map((f) => f.label);
  const send = async () => {
    const r = await run(b.submit, v);
    // a file that went up is not sent twice, nor is a message once its page came back; a form that only answers (an estimate) keeps what was typed
    if (r.ok && r.read) setSent(v);
    else if (r.ok) setV((x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, isPicked(y) ? '' : y])));
    setMsg(r.message ? { ok: r.ok, text: r.message } : null);
  };
  const one = (f: F) => {
    if (f.kind === 'file') return <FileField key={f.id} f={f} value={v[f.id]} set={(x) => setV({ ...v, [f.id]: x })} />;
    if (f.kind === 'date') return <DateField key={f.id} label={f.label} value={String(v[f.id] ?? '')} required={f.required} set={(x) => setV({ ...v, [f.id]: x })} />;
    if (f.kind === 'switch') return <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{f.label}</Text><Toggle value={!!v[f.id]} onChange={(x) => setV({ ...v, [f.id]: x })} label={f.label} /></View>;
    if (f.kind === 'select' && f.options.length > LONG_SELECT) return <LongSelect key={f.id} f={f} value={v[f.id]} set={(x) => setV({ ...v, [f.id]: x })} />;
    if (f.kind === 'select') return (
      <View key={f.id} style={{ gap: space.xs }}><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{f.options.map((o) => <Button key={o.value} kind={v[f.id] === o.value ? 'primary' : 'quiet'} title={o.label} onPress={() => setV({ ...v, [f.id]: o.value })} />)}</View></View>);
    const k = f.kind;
    return <Field key={f.id} label={f.label} value={String(v[f.id] ?? '')} onChangeText={(x) => setV({ ...v, [f.id]: x })} multiline={k === 'long'} numberOfLines={k === 'long' ? 4 : 1}
      {...(k === 'email' ? { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' } as const : k === 'number' ? { keyboardType: 'decimal-pad' /* an iPhone's number-pad has no point: 12.50 could not be typed */ } as const : k === 'code' ? { keyboardType: 'number-pad', autoCapitalize: 'none' } as const : k === 'password' ? { autoCapitalize: 'none', secureTextEntry: true } as const : {})}
      placeholder={'hint' in f ? f.hint : undefined} />;
  };
  return (
    <View style={{ gap: space.m }}>
      <FormVoice fields={b.fields} values={v} onFill={(got) => setV((x) => ({ ...x, ...got }))} />
      {b.fields.map((f) => { if (hidden.has(f.id)) return null; const k = after.indexOf(f.id), add = b.repeat?.[k]?.add;
        return add ? <Fragment key={f.id}>{one(f)}<Button kind="quiet" title={add} onPress={() => setMore((m) => (b.repeat ?? []).map((_, j) => (m[j] ?? 0) + (j === k ? 1 : 0)))} /></Fragment> : one(f); })}
      {missing.length ? <Text style={{ color: c.text2, fontSize: type.small }}>Still needed: {missing.join(', ')}</Text> : null}
      <Button title={b.submit.label} onPress={send} busy={busy} disabled={missing.length > 0} />
      {msg ? msg.ok ? <Done key={msg.text} tap={false}>{msg.text}</Done> : <Note kind="bad">{msg.text}</Note> : null}
    </View>
  );
}

/** Draws a list of view blocks with the app's own components. `go` opens a route, `run` sends a write. */
/** `ask` reads a path of the app's API for a block that keeps itself new (the Live map). */
export type AskPath = (path: string) => Promise<{ status: number; body: unknown }>;
export function Blocks({ blocks, go, run, busy, custom, ask, page = blocks, next }: { blocks: Block[]; /** every block of the page, when `blocks` is one part of it */ page?: Block[]; /** what an empty page offers to do (look.ts nextAction) */ next?: { label: string; onPress: () => void }; go: (to: string) => void; run: Run; busy: boolean; custom?: CustomBlocks; ask?: AskPath }) {
  const { c } = useTheme();
  const alone = onlyList(page);   // a page that is one empty list says so in the middle; one empty part of a page is a quiet line
  const oneUp = useWindowDimensions().fontScale > LARGE_TEXT;
  // two short buttons that follow each other share one line
  const drawAll = (list: Block[]) => buttonRows(list, oneUp).map((row) => {
    const i = list.indexOf(row[0]!);
    return row.length === 1 ? draw(row[0]!, i) : <View key={i} style={{ flexDirection: 'row', gap: space.s }}>{row.map((x, j) => <View key={j} style={{ flex: 1 }}>{draw(x, i + j)}</View>)}</View>;
  });
  const emptyList = (b: Extract<Block, { t: 'list' }>) => {
    const line = b.empty ?? 'Nothing here yet', icon = iconFor(`${b.title ?? ''} ${line}`, 'folder');
    const action = b.action ? { label: b.action.label, onPress: () => go(b.action!.to) } : undefined;
    if (alone) return <Empty title={line} icon={icon} action={action ?? next} />;
    if (!line) return null;
    return (
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}><TabIcon name={icon} color={c.text2} size={18} /><View style={{ flex: 1 }}><P quiet>{line}</P></View></View>
        {action ? <Button kind="quiet" title={action.label} onPress={action.onPress} /> : null}
      </View>);
  };
  const draw = (b: Block, i: number): React.ReactNode => {
    switch (b.t) {
      case 'h1': case 'h2': case 'h3': {
        const h = b.t === 'h1' ? <H1>{b.text}</H1> : b.t === 'h2' ? <H2>{b.text}</H2> : <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{b.text}</Text>;
        return b.eyebrow ? <View key={i} style={{ gap: space.xs }}>{eyebrowOf(b.eyebrow, c.ink)}{h}</View> : <View key={i}>{h}</View>;
      }
      case 'p': return <P key={i}>{linked(b.text)}</P>;
      case 'quiet': return <P key={i} quiet>{linked(b.text)}</P>;
      case 'note': return <Note key={i} kind={b.tone === 'accent' ? 'ok' : b.tone}>{b.text}</Note>;
      case 'badges': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x, j) => <Badge key={j} kind={tone(x.tone)}>{x.text}</Badge>)}</View>;
      case 'kv': return <View key={i} style={{ gap: space.xs }}>{b.rows.map(([k, v], j) => <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text2, fontSize: type.small, flexShrink: 0, maxWidth: '60%' }}>{k}</Text><Text style={{ color: c.text, fontSize: type.body, flexShrink: 1, minWidth: 0, textAlign: 'right' }}>{v}</Text></View>)}</View>;
      case 'list': {
        const pictured = b.items.some((x) => x.image);   // one picture in a list: every row keeps its place, so the words line up
        return (
          <View key={i}>{b.title ? <H2>{b.title}</H2> : null}
            {b.items.length ? b.items.map((x) => (
              <Row key={x.id} title={x.title} detail={x.detail} image={pictured ? x.image ?? '' : undefined} trailing={x.badge ? x.badge.text : x.trailing} tone={rowTone(x.badge?.tone)} onPress={x.to ? () => go(x.to!) : undefined} />)) : emptyList(b)}
          </View>);
      }
      case 'image': return b.fit === 'contain'
        ? <View key={i} style={{ aspectRatio: b.ratio ?? 4 / 3, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }}><Image source={{ uri: b.src }} accessibilityLabel={b.alt} style={{ flex: 1 }} resizeMode="contain" /></View>
        : <Photo key={i} uri={b.src} alt={b.alt} ratio={b.ratio} />;
      case 'button': return <Button key={i} title={b.label} kind={b.kind === 'quiet' ? 'quiet' : 'primary'} onPress={() => (b.act ? run(b.act) : b.to ? go(b.to) : undefined)} busy={busy && !!b.act} />;
      case 'form': return <FormBlock key={i} b={b} run={run} busy={busy} />;
      case 'card': return <Reveal key={i} i={i}><Card onPress={b.to ? () => go(b.to!) : undefined}>{b.icon ? <Text accessible={false} style={{ fontSize: type.h2 }}>{b.icon}</Text> : null}{b.number ? <Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700' }}>{b.number}</Text> : null}{drawAll(b.blocks)}</Card></Reveal>;
      case 'chips': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x) => <Button key={x.to} kind={x.on ? 'primary' : 'quiet'} title={x.label} onPress={() => go(x.to)} />)}</View>;
      case 'steps': return <View key={i} style={{ gap: space.m }}>{b.items.map((x, j) => <Card key={j}><Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700' }}>{String(j + 1).padStart(2, '0')}</Text><Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{x.title}</Text>{x.text ? <P quiet>{x.text}</P> : null}</Card>)}</View>;
      // two tiles a row, a lone one fills it
      case 'stats': return <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((x, j) => (
        <View key={j} style={{ flexGrow: 1, flexBasis: oneUp ? '100%' : '40%' }}>
          <Card onPress={x.to ? () => go(x.to!) : undefined} label={x.to ? `${x.label}, ${x.value}${x.unit ? ` ${x.unit}` : ''}. Opens.` : undefined}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><TabIcon name={isIcon(x.icon) ? x.icon : iconFor(`${String(x.value).startsWith('$') ? '$ ' : ''}${x.label}`, 'chart')} color={c.ink} />{x.to ? <TabIcon name="next" color={c.text2} size={18} /> : null}</View>
            <Text style={{ color: x.tone ? c[x.tone === 'accent' ? 'ink' : x.tone] : c.text, fontSize: type.h2, fontWeight: '700' }}>{x.value}{x.unit ? <Text style={{ fontSize: type.small, fontWeight: '500', color: c.text2 }}> {x.unit}</Text> : null}</Text>
            <Text style={{ color: c.text2, fontSize: type.small }}>{x.label}</Text>
          </Card>
        </View>))}</View>;
      case 'faq': return <View key={i} style={{ gap: space.m }}>{b.items.map((x, j) => <Card key={j}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{x.q}</Text><P quiet>{x.a}</P></Card>)}</View>;
      case 'code': return <Card key={i}><Text selectable style={{ color: c.text, fontFamily: 'Courier', fontSize: type.small }}>{b.text}</Text>{b.copy ? <CopyButton value={b.text} /> : null}</Card>;
      case 'map': return b.live ? <LiveMap key={i} {...b.live} ask={ask && b.live.ask ? (q) => ask(b.live!.ask! + q) : undefined} b={b} onOpen={go} /> : <VisitorMap key={i} b={b} />;
      case 'hero': case 'showcase': case 'marquee': case 'places': case 'timeline': case 'footer': return drawMarketing(b, i, go);
      case 'table': return (
        <View key={i} accessibilityRole="summary" style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, overflow: 'hidden' }}>
          {[b.head, ...b.rows].map((r, y) => <View key={y} style={{ flexDirection: 'row', backgroundColor: y === 0 ? c.surface : c.card, borderTopWidth: y ? 1 : 0, borderColor: c.line }}>
            {r.map((cell, x) => <Text key={x} style={{ flex: 1, padding: space.s, color: y === 0 ? c.text2 : c.text, fontSize: type.small, fontWeight: y === 0 ? '700' : '400', textAlign: b.right?.includes(x) ? 'right' : 'left' }}>{cell}</Text>)}
          </View>)}
        </View>);
      case 'bars': {
        const max = b.max ?? Math.max(1, ...b.items.map((x) => x.value));
        return <View key={i} style={{ gap: space.s }}>{b.items.map((x, j) => (
          <View key={j} accessible accessibilityLabel={`${x.label}, ${x.text ?? x.value}`} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text, fontSize: type.small, flexShrink: 1 }}>{x.label}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{x.text ?? String(x.value)}</Text></View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface, overflow: 'hidden' }}><View style={{ height: 8, width: `${Math.max(2, Math.min(100, (x.value / max) * 100))}%`, backgroundColor: x.tone && x.tone !== 'accent' ? c[x.tone] : c.ink }} /></View>
          </View>))}</View>;
      }
      case 'track': return (
        <View key={i} accessible accessibilityLabel={trackLine(b)} style={{ gap: space.xs }}>
          <View style={{ flexDirection: 'row', gap: space.xs }}>{b.steps.map((x, j) => <View key={j} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: j <= b.at ? c.ink : c.line }} />)}</View>
          <Text style={{ color: c.text2, fontSize: type.small }}>{trackLine(b)}</Text>
        </View>);
      case 'divider': return <View key={i} accessibilityElementsHidden importantForAccessibility="no" style={{ height: 1, backgroundColor: c.line }} />;
      case 'rich': return <Text key={i} style={{ fontSize: type.body, lineHeight: 22, color: b.quiet ? c.text2 : c.text }}>{b.parts.map((x, j) => x.to
        ? <Text key={j} accessibilityRole="link" onPress={() => (/^https?:|^mailto:|^tel:/.test(x.to!) ? Linking.openURL(x.to!) : go(x.to!))} style={{ color: c.ink, textDecorationLine: 'underline', fontWeight: x.bold ? '700' : '400' }}>{x.text}</Text>
        : <Text key={j} style={{ fontWeight: x.bold ? '700' : '400' }}>{x.text}</Text>)}</Text>;
      case 'section': return <View key={i} style={{ gap: space.xs, paddingTop: space.m }}>{b.eyebrow ? eyebrowOf(b.eyebrow, c.ink) : null}<H2>{b.title}</H2>{b.accent ? <View accessible={false} style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: c.ink }} /> : null}{b.lead ? <P quiet>{b.lead}</P> : null}</View>;
      case 'panel': return <View key={i} style={{ gap: space.m, padding: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: b.tone && b.tone !== 'accent' ? c[b.tone] : c.line, backgroundColor: c.surface }}>{b.title ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{b.title}</Text> : null}{drawAll(b.blocks)}</View>;
      case 'bullets': return <View key={i} style={{ gap: space.xs }}>{b.items.map((x, j) => <View key={j} style={{ flexDirection: 'row', gap: space.s }}><Text accessible={false} style={{ color: c.ink, fontSize: type.body, width: 18 }}>{b.style === 'checks' ? '✓' : '•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }}>{x}</Text></View>)}</View>;
      case 'custom': { const f = custom?.[b.key]; return f ? <View key={i}>{f(b.props ?? {}, { go, run, busy })}</View> : <Note key={i} kind="warn">This part is not in this version of the app. Update the app.</Note>; }
      case 'qr': return <QrBlock key={i} rows={b.rows} alt={b.alt} />;
    }
  };
  const keys = blockKeys(buttonRows(blocks, oneUp).map((row) => row[0]!));
  return <View style={{ gap: space.m }}>{drawAll(blocks).map((x, j) => <Fragment key={keys[j]}>{x}</Fragment>)}</View>;
}
export const confirmAct = (a: Act): Promise<boolean> => (a.confirm ? new Promise((res) => Alert.alert(a.label, a.confirm, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: a.label, style: a.kind === 'danger' ? 'destructive' : 'default', onPress: () => res(true) }])) : Promise.resolve(true));

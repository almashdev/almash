import { Column, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import type { WidgetEnvironment } from 'expo-widgets';
import type { Board, BoardProps, GlanceLook } from '../../../glance/model.ts';

// REQ-120: the same board on an Android Home Screen, in the parts Android widgets draw (no running clock there: the row and the
// label carry the time in words). Everything it uses is declared inside (home-ios.tsx says why).
export const HomeAndroid = (props: BoardProps, env: WidgetEnvironment) => {
  'widget';
  const look = JSON.parse(props.look) as GlanceLook;
  const b = (props.board ? JSON.parse(props.board) : null) as Board | null;
  const pics = JSON.parse(props.pics || '{}') as Record<string, string>;
  const c = env.colorScheme === 'dark' ? look.dark : look.light;
  const TONE = { brand: c.brand, good: c.good, warn: c.warn, bad: c.bad, quiet: c.dim } as const;
  const empty = props.state === 'out' ? { big: 'Sign in', small: 'to see your day here' }
    : props.state === 'in' ? { big: 'All clear', small: 'Nothing coming up' }
      : { big: `Open ${look.name}`, small: 'to show your day here' };
  const link = (path: string) => openURL(`${look.scheme}://${path.replace(/^\/+/, '')}`);
  const value = b ? b.lead.value : empty.big;
  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), paddingAll(14), link(b ? b.path : '/')]}>
      <Text color={c.dim} maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>{b ? b.title : look.name}</Text>
      <Text color={c.text} maxLines={1} style={{ fontSize: value.length > 7 ? 20 : 30, fontWeight: 'bold' }}>{value}</Text>
      <Text color={b ? TONE[b.lead.tone] : c.dim} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{b ? b.lead.label : empty.small}</Text>
      {b ? <Spacer modifiers={[height(8)]} /> : null}
      {b ? b.rows.slice(0, 3).map((r, i) => (
        <Row key={String(i)} modifiers={[fillMaxWidth(), padding(0, 3, 0, 3), link(r.path)]}>
          {r.pic && pics[r.pic] ? <Image source={{ uri: pics[r.pic]! }} contentScale="crop" contentDescription={null} modifiers={[size(30, 22), ...(env.colorScheme === 'dark' ? [background('#EDEDF0')] : []), cornerRadius(6)]} /> : null}
          {r.pic && pics[r.pic] ? <Spacer modifiers={[width(8)]} /> : null}
          <Text color={r.tone === 'bad' ? c.bad : c.text} maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>{r.time}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color={c.text} maxLines={1} style={{ fontSize: 12 }}>{r.title}</Text>
        </Row>)) : null}
      {b && !b.rows.length && b.nothing ? <Text color={c.dim} maxLines={1} style={{ fontSize: 12 }}>{b.nothing}</Text> : null}
    </Column>);
};

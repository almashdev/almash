import { Circle, HStack, Image, Link, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, aspectRatio, background, clipShape, containerBackground, font, foregroundStyle, frame, layoutPriority, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding, resizable, shadow, shapes, widgetAccentedRenderingMode, widgetURL } from '@expo/ui/swift-ui/modifiers';
import type { WidgetEnvironment } from 'expo-widgets';
import type { Board, BoardChoice, BoardProps, BoardRow, GlanceLook } from '../../../glance/model.ts';

// REQ-120: the brand's widget on the iPhone Home Screen (small, medium, large) and Lock Screen (circular, rectangular, inline).
// It draws the server's board (glance/model.ts): the one thing to read first and up to three rows, each opening its own page.
// Everything it uses is declared inside: the phone runs this function by itself, away from the app, so it can reach nothing
// outside it but the view parts and props. A row or the first thing may have a picture (an item's own public photo); a picture
// never holds text and never shows on the Lock Screen sizes. Only an app that has expo-widgets and @expo/ui imports this file.
export const HomeIos = (props: BoardProps, env: WidgetEnvironment<{ show?: string }>) => {
  'widget';
  const ICON = { clock: 'clock.fill', car: 'car.fill', home: 'house.fill', job: 'briefcase.fill', alert: 'exclamationmark.triangle.fill', done: 'checkmark.circle.fill', person: 'person.fill', box: 'shippingbox.fill',
    calendar: 'calendar', chat: 'bubble.left.fill', key: 'key.fill', route: 'location.fill', print: 'printer.fill', chain: 'link', boat: 'sailboat.fill', bed: 'bed.double.fill' } as const;
  type Symbol = (typeof ICON)[keyof typeof ICON];
  const look = JSON.parse(props.look) as GlanceLook;
  // Edit Widget > Show, else the server's first board. A choice this person no longer has falls back to it too
  const show = env.configuration?.show;
  const b = ((JSON.parse(props.more || '[]') as BoardChoice[]).find((m) => m.name === show)?.board ?? (props.board ? JSON.parse(props.board) : null)) as Board | null;
  const pics = JSON.parse(props.pics || '{}') as Record<string, string>;
  const picOf = (p?: string) => (p ? pics[p] : undefined);
  // a tinted or clear Home Screen paints every colour the same: nothing may be told by colour alone, and a solid shape behind
  // a text would hide it, so shapes are see-through there
  const clear = env.widgetRenderingMode === 'accented';
  const dark = clear || env.colorScheme === 'dark';
  const c = clear ? { bg: '#00000000', card: '#FFFFFF24', text: '#FFFFFF', dim: '#FFFFFFB3', brand: '#FFFFFF', good: '#FFFFFF', warn: '#FFFFFF', bad: '#FFFFFF' } : dark ? look.dark : look.light;
  const panel = clear ? '#FFFFFF1F' : dark ? c.card : c.bg;
  const spot = clear ? '#FFFFFF2E' : dark ? c.bg : c.card;
  const TONE = { brand: c.brand, good: c.good, warn: c.warn, bad: c.bad, quiet: c.dim } as const;
  const mark = look.symbol as Symbol;
  // with no board: what to do about it, in two or three words, and the line under it
  const empty = props.state === 'out' ? { big: 'Sign in', small: 'to see your day here', short: 'Sign in' }
    : props.state === 'in' ? { big: 'All clear', small: 'Nothing coming up', short: 'Clear' }
      : { big: `Open ${look.name}`, small: 'to show your day here', short: 'Open' };
  const link = (path: string) => `${look.scheme}://${path.replace(/^\/+/, '')}`;
  const url = link(b ? b.path : '/');
  const now = (env.date ?? new Date()).getTime();
  const until = b && b.lead.until && Date.parse(b.lead.until) > now ? new Date(b.lead.until) : null;
  const rows = b ? b.rows : [];
  // the small sizes have room for one row: not the job the words above it already name
  const first = rows.find((r) => r.title !== b?.lead.label) ?? rows[0];
  // one small line holds about 22 letters: the time and the title, else the title alone. A thing named above needs only its time
  const next = !first ? '' : first.title === b?.lead.label && first.time ? first.time : `${first.time} ${first.title}`.trim().length <= 22 ? `${first.time} ${first.title}`.trim() : first.title;
  const fam = env.widgetFamily ?? 'systemSmall';

  if (fam === 'accessoryInline') return <Text modifiers={[widgetURL(url)]}>{b ? `${b.lead.value} ${b.lead.label}` : `${look.name}: ${empty.big}`}</Text>;
  if (fam === 'accessoryCircular') {
    // "9:30 a.m." is "9:30" here; words that do not fit go small under the picture
    const short = b ? (b.lead.value.length <= 5 ? b.lead.value : /^\d[\d:]*/.exec(b.lead.value)?.[0] ?? null) : null;
    return (
      <VStack spacing={0} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <Image systemName={b ? ICON[b.lead.icon] : mark} size={short ? 12 : 22} />
        {short ? <Text modifiers={[font({ size: 20, weight: 'bold', design: 'rounded' }), minimumScaleFactor(0.5), lineLimit(1), monospacedDigit()]}>{short}</Text> : null}
        {short ? null : <Text modifiers={[font({ size: 9, weight: 'medium' }), lineLimit(1), minimumScaleFactor(0.6)]}>{b ? b.lead.value : empty.short}</Text>}
      </VStack>);
  }
  if (fam === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(url), containerBackground('clear', 'widget')]}>
        <HStack spacing={4}>
          <Image systemName={b ? ICON[b.lead.icon] : mark} size={12} />
          <Text modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.7)]}>{b ? b.lead.value : empty.big}</Text>
          <Spacer />
        </HStack>
        {until ? <Text date={until} dateStyle="relative" modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]} />
          : <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1), minimumScaleFactor(0.8)]}>{b ? b.lead.label : empty.small}</Text>}
        {b ? <Text modifiers={[font({ size: 12 }), lineLimit(1), minimumScaleFactor(0.8)]}>{first ? next : b.nothing}</Text> : null}
      </VStack>);
  }

  const Brand = () => (
    <HStack spacing={5}>
      <Image systemName={mark} size={12} color={c.brand} />
      <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(c.text), lineLimit(1), minimumScaleFactor(0.8)]}>{b ? b.title : look.name}</Text>
    </HStack>);
  // the raised chip: the one thing that needs somebody. The card's own colour on the tone reads as well as the tone on the card
  const Chip = () => (b?.chip ? (
    <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(clear ? c.text : c.bg), lineLimit(1), minimumScaleFactor(0.85), padding({ horizontal: 8, vertical: 3 }), background(clear ? spot : TONE[b.chip.tone], shapes.capsule()),
      ...(clear || dark ? [] : [shadow({ color: '#00000033', radius: 3, y: 2 })]),
      // last: under the padding it has no effect, and the chip was cut ("Appro...")
      layoutPriority(1)]}>{b.chip.text}</Text>) : null);
  // written as the server writes every other time ("6:51 p.m."), not the phone's "6:51 PM"
  const read = new Date(props.at || 0);
  const readAt = `${read.getHours() % 12 || 12}:${String(read.getMinutes()).padStart(2, '0')} ${read.getHours() < 12 ? 'a.m.' : 'p.m.'}`;
  const small = [font({ size: 10 }), foregroundStyle(c.dim), lineLimit(1)];
  const Asof = () => (props.at && b ? (
    <HStack spacing={3}>
      <Image systemName="arrow.clockwise" size={8} color={c.dim} />
      {now - read.getTime() >= 20 * 3600_000 ? <Text date={read} dateStyle="date" modifiers={small} /> : <Text modifiers={small}>{readAt}</Text>}
    </HStack>) : null);
  /** `tight`: one line each, for the small widget with a photo above */
  const Lead = ({ size, tight }: { size: number; tight?: boolean }) => {
    const value = b ? b.lead.value : empty.big;
    const long = value.length > 7;
    return (
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[font({ size: long ? (size > 45 ? 32 : 20) : value.length > 4 ? Math.round(size * 0.68) : size, weight: 'bold', design: 'rounded' }), foregroundStyle(c.text), lineLimit(long && !tight ? 2 : 1), minimumScaleFactor(0.6), monospacedDigit()]}>{value}</Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b ? TONE[b.lead.tone] : c.dim), lineLimit(tight ? 1 : 2), minimumScaleFactor(0.8)]}>{b ? b.lead.label : empty.small}</Text>
        {until ? <Text date={until} dateStyle="relative" modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(c.text), lineLimit(1), minimumScaleFactor(0.7), monospacedDigit()]} /> : null}
      </VStack>);
  };
  // a cut-out of a dark thing (a black hoodie) is lost on a dark card: it stands on a light plate there. A full photo covers it
  const Photo = ({ src, w, h, r }: { src: string; w: number; h: number; r: number }) => (
    <Image uiImage={src} modifiers={[resizable(), widgetAccentedRenderingMode('desaturated'), aspectRatio({ contentMode: 'fill' }), frame({ width: w, height: h }), ...(dark && !clear ? [background('#EDEDF0')] : []), clipShape('roundedRectangle', r), accessibilityHidden(true)]} />);
  const leadPic = b ? picOf(b.lead.pic) : undefined;
  // a day or a clock time goes under the title where the two would cut each other: always in the medium size (`narrow`), in the
  // large one with a long title. A count stays at the right
  const Row = ({ r, narrow }: { r: BoardRow; narrow?: boolean }) => {
    const [circle, title, small, gap] = narrow ? [24, 12, 11, 7] : [32, 16, 13, 10];
    const under = r.time.length > 5 && (narrow || r.title.length + r.time.length > 24);
    const src = picOf(r.pic);
    // the medium size holds about 27 small letters under a title: past that a date gives up its weekday, then the note goes
    const both = [under ? r.time : '', r.note].filter(Boolean).join(' · ');
    const brief = both.replace(/^[A-Z][a-z]{2}, /, '');
    const note = !narrow || !under || both.length <= 27 ? both : brief.length <= 27 ? brief : r.time;
    return (
    <Link destination={link(r.path)}>
      <HStack spacing={gap}>
        {src ? <Photo src={src} w={narrow ? 32 : 46} h={narrow ? 26 : 34} r={narrow ? 7 : 9} /> : (
          <ZStack>
            <Circle modifiers={[frame({ width: circle, height: circle }), foregroundStyle(narrow ? c.card : spot)]} />
            <Image systemName={ICON[r.icon]} size={small} color={TONE[r.tone]} />
          </ZStack>)}
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ size: title, weight: 'semibold' }), foregroundStyle(c.text), lineLimit(note ? 1 : 2), minimumScaleFactor(0.85)]}>{r.title}</Text>
          {note ? <Text modifiers={[font({ size: small }), foregroundStyle(c.dim), lineLimit(1), minimumScaleFactor(0.85)]}>{note}</Text> : null}
        </VStack>
        <Spacer minLength={4} />
        {under ? null : <Text modifiers={[font({ size: title - (narrow ? 0 : 1), weight: 'bold' }), foregroundStyle(r.tone === 'bad' ? c.bad : c.text), lineLimit(1), multilineTextAlignment('trailing'), monospacedDigit(), layoutPriority(1)]}>{r.time}</Text>}
      </HStack>
    </Link>);
  };
  const Nothing = () => (b && b.nothing ? (
    <HStack spacing={6}>
      <Image systemName="checkmark.circle.fill" size={14} color={c.good} />
      <Text modifiers={[font({ size: 12 }), foregroundStyle(c.dim), lineLimit(2)]}>{b.nothing}</Text>
      <Spacer minLength={0} />
    </HStack>) : null);
  // the brand's own card colours: a soft fall from one to the other, and the rows on a raised panel
  const shell = [widgetURL(url), containerBackground(clear ? c.bg : { type: 'linearGradient', colors: [c.bg, dark ? c.bg : c.card], startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } }, 'widget')];
  const raised = [background(panel, shapes.roundedRectangle({ cornerRadius: 16 })), ...(clear || dark ? [] : [shadow({ color: '#0000001F', radius: 5, y: 3 })])];

  if (fam === 'systemMedium') {
    if (!b) return <HStack modifiers={shell}><VStack alignment="leading" spacing={4}><Brand /><Spacer /><Lead size={40} /></VStack><Spacer /><Image systemName={mark} size={54} color={c.brand} /></HStack>;
    return (
      <HStack spacing={14} modifiers={shell}>
        <VStack alignment="leading" spacing={2} modifiers={[frame({ width: 112, alignment: 'leading' })]}>
          <Brand /><Spacer minLength={2} /><Lead size={38} /><Spacer minLength={2} />{b.chip ? <Chip /> : <Asof />}
        </VStack>
        <VStack alignment="leading" spacing={8}>
          <Spacer minLength={0} />
          {leadPic && rows.length < 2 ? <Link destination={link(b.lead.path)}><Photo src={leadPic} w={150} h={rows.length ? 64 : 100} r={14} /></Link> : null}
          {rows.length ? rows.slice(0, 3).map((r, i) => <Row key={String(i)} r={leadPic && rows.length < 2 ? { ...r, pic: undefined } : r} narrow />) : leadPic ? null : <Nothing />}
          <Spacer minLength={0} />
        </VStack>
      </HStack>);
  }
  if (fam === 'systemLarge' || fam === 'systemExtraLarge') {
    return (
      <VStack alignment="leading" spacing={8} modifiers={shell}>
        <HStack spacing={8}><Brand /><Spacer /><Asof /><Chip /></HStack>
        <Spacer minLength={0} />
        <HStack spacing={12}>
          <Lead size={52} />
          <Spacer minLength={0} />
          {leadPic && b ? <Link destination={link(b.lead.path)}><Photo src={leadPic} w={120} h={84} r={16} /></Link> : b ? null : <Image systemName={mark} size={72} color={c.brand} />}
        </HStack>
        <Spacer minLength={0} />
        {rows.length ? <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 12, vertical: 11 }), ...raised]}>{rows.map((r, i) => <Row key={String(i)} r={r} />)}</VStack> : <Nothing />}
      </VStack>);
  }
  if (leadPic) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={shell}>
        <HStack alignment="top"><Photo src={leadPic} w={56} h={40} r={10} /><Spacer minLength={0} />{b?.chip && b.chip.text.length <= 10 ? <Chip /> : <Image systemName={mark} size={14} color={c.brand} />}</HStack>
        <Spacer minLength={0} />
        <Lead size={30} tight />
      </VStack>);
  }
  return (
    <VStack alignment="leading" spacing={4} modifiers={shell}>
      {/* no room for both: the chip keeps its words, the title gives way to the brand's icon */}
      <HStack spacing={4}>{b?.chip && b.chip.text.length * 6 + b.title.length * 5.4 > 90 ? <Image systemName={mark} size={14} color={c.brand} /> : <Brand />}<Spacer minLength={0} /><Chip /></HStack>
      <Spacer minLength={0} />
      <Lead size={40} />
      <Spacer minLength={0} />
      {first ? (
        <HStack spacing={4} modifiers={[padding({ top: 2 })]}>
          <Image systemName={ICON[first.icon]} size={9} color={TONE[first.tone]} />
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(c.text), lineLimit(1), minimumScaleFactor(0.75), monospacedDigit()]}>{next}</Text>
        </HStack>) : null}
    </VStack>);
};

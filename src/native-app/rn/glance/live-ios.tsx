import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { activityBackgroundTint, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import type { LiveActivityEnvironment } from 'expo-widgets';
import type { LiveProps } from '../../../glance/model.ts';

// REQ-120: the brand's Lock Screen card and every part of the Dynamic Island for the one thing in progress now. The app starts
// and changes it while it is open (sync.ts), the server through Firebase while it is closed (glance/live-push.ts). A tap opens
// the card's own page. Everything it uses is declared inside (home-ios.tsx says why).
export const LiveIos = (p: LiveProps, env: LiveActivityEnvironment) => {
  'widget';
  const ICON = { clock: 'clock.fill', car: 'car.fill', home: 'house.fill', job: 'briefcase.fill', alert: 'exclamationmark.triangle.fill', done: 'checkmark.circle.fill', person: 'person.fill', box: 'shippingbox.fill',
    calendar: 'calendar', chat: 'bubble.left.fill', key: 'key.fill', route: 'location.fill', print: 'printer.fill', chain: 'link', boat: 'sailboat.fill', bed: 'bed.double.fill' } as const;
  const icon = ICON[p.icon as keyof typeof ICON] ?? 'clock.fill';
  const tint = env.isLuminanceReduced ? '#FFFFFF' : p.brand;
  const now = new Date();
  const due = p.endsAt ? new Date(p.endsAt) : null;
  const from = p.startsAt ? new Date(p.startsAt) : null;
  // a countdown that ran out, or a card the phone can no longer vouch for, says its word instead of standing at 0:00
  const down = due !== null && !env.isStale && due.getTime() > now.getTime();
  const up = due === null && from !== null && !env.isStale;
  const open = widgetURL(p.url);
  // a clock takes only its own width: without a frame it asks for half the row and cuts the title
  const Clock = ({ size, width, colour }: { size: number; width: number; colour: string }) => {
    const face = [font({ size, weight: 'bold' }), foregroundStyle(colour), monospacedDigit(), lineLimit(1), multilineTextAlignment('trailing'), frame({ width, alignment: 'trailing' })];
    if (down && due) return <Text timerInterval={{ lower: now, upper: due }} modifiers={face} />;
    if (up && from) return <Text timerInterval={{ lower: from, upper: new Date(from.getTime() + 8 * 3600_000) }} countsDown={false} modifiers={face} />;
    return <Text modifiers={[font({ size: Math.min(size, 15), weight: 'semibold' }), foregroundStyle(colour), lineLimit(1), minimumScaleFactor(0.7)]}>{p.short}</Text>;
  };
  const short = down && due !== null && due.getTime() - now.getTime() < 3600_000;
  const Words = ({ big }: { big: number }) => (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: big, weight: 'bold' }), foregroundStyle(p.text), lineLimit(1), minimumScaleFactor(0.8)]}>{p.title}</Text>
      {p.step ? <Text modifiers={[font({ size: 13 }), foregroundStyle(p.dim), lineLimit(2), minimumScaleFactor(0.8)]}>{p.step}</Text> : null}
    </VStack>);
  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 16 }), activityBackgroundTint(p.bg), open]}>
        <Image systemName={icon} size={22} color={tint} />
        <Words big={17} />
        <Spacer minLength={4} />
        <Clock size={22} width={short ? 72 : 104} colour={p.text} />
      </HStack>),
    bannerSmall: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ all: 8 }), activityBackgroundTint(p.bg), open]}>
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(p.text), lineLimit(1), minimumScaleFactor(0.7)]}>{p.title}</Text>
        <Clock size={16} width={76} colour={p.text} />
      </VStack>),
    compactLeading: <Image systemName={icon} size={17} color={tint} modifiers={[open]} />,
    // a countdown under an hour never needs the hour's room, and a narrow island leaves the signal and wifi in sight
    compactTrailing: <Clock size={14} width={short ? 44 : 62} colour="#FFFFFF" />,
    minimal: <Image systemName={icon} size={17} color={tint} modifiers={[open]} />,
    expandedLeading: <Image systemName={icon} size={24} color={tint} modifiers={[padding({ all: 8 })]} />,
    expandedTrailing: <VStack modifiers={[padding({ all: 8 })]}><Clock size={22} width={110} colour="#FFFFFF" /></VStack>,
    expandedBottom: (
      <HStack modifiers={[padding({ horizontal: 8, bottom: 8 }), open]}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 16, weight: 'bold' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.8)]}>{p.title}</Text>
          {p.step ? <Text modifiers={[font({ size: 13 }), foregroundStyle('#B3B3B3'), lineLimit(1), minimumScaleFactor(0.8)]}>{p.step}</Text> : null}
        </VStack>
        <Spacer />
      </HStack>)
  };
};

import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Outbox } from '../../uploads/core';
import { useUploads, useUploadUser } from '../../uploads/use';
import type { AppUploads, PickOptions } from './uploads';
import { space, type, useTheme } from './theme';
import { Button, P } from './ui';

/** Many photos at once from the library, or one from the camera. The person can carry on while they send. */
export function MultiPhoto({ box, label, hint, camera = true, chooseLabel, ...o }: PickOptions & { box: AppUploads; label: string; hint?: string; camera?: boolean; chooseLabel?: string }) {
  useUploads(box);
  const { c, look } = useTheme();
  const w = box.words;
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const jobs = box.group(o.group);
  const full = jobs.length + (o.already ?? 0) >= (o.max ?? 40);
  useEffect(() => box.show(o.group), [box, o.group]);
  const go = async (from: 'library' | 'camera') => { setBusy(true); try { setNote(await box.pick(from, o)); } finally { setBusy(false); } };
  const line = [note, box.line(o.group)].filter(Boolean).join(' ');
  return (
    <View style={{ gap: space.s }}>
      <Text style={[look.strong, { color: c.text, fontSize: type.body }]}>{label}</Text>
      {hint ? <P quiet>{hint}</P> : null}
      <Button title={chooseLabel ?? w.choose} kind="quiet" busy={busy} disabled={full} onPress={() => go('library')} />
      {camera ? <Button title={w.camera} kind="quiet" disabled={busy || full} onPress={() => go('camera')} /> : null}
      {line ? <Text accessibilityLiveRegion="polite" style={[look.words, { color: c.text2, fontSize: type.body }]}>{line}</Text> : null}
      {jobs.map((j, i) => {
        const state = j.state === 'refused' ? j.error ?? w.refused : j.state === 'done' ? w.done : j.state === 'sending' ? `${w.sending}${j.progress ? ` ${j.progress}%` : ''}` : j.error ? w.retrying : w.waiting;
        const uri = j.file?.uri;
        return (
          <View key={j.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m, borderTopWidth: 1, borderColor: c.line, paddingVertical: space.s }}>
            <View style={{ width: 64, height: 64, borderRadius: look.inner, overflow: 'hidden', backgroundColor: c.surface }}>
              {uri && j.type.startsWith('image/') ? <Image source={{ uri }} resizeMethod="resize" accessible={false} style={{ flex: 1 }} /> : null}
            </View>
            <Text style={[look.words, { flex: 1, minWidth: 96, color: j.state === 'refused' ? c.bad : c.text, fontSize: type.body }]}>{state}</Text>
            <View style={{ flexDirection: 'row', gap: space.s, width: j.state === 'refused' ? '100%' : undefined }}>
              {j.state === 'refused' ? <Button title={w.retry} label={`${w.retry} ${w.photo(i + 1)}`} kind="quiet" onPress={() => box.retry(j.id)} /> : null}
              <Button title={w.remove} label={`${w.remove} ${w.photo(i + 1)}`} kind="quiet" onPress={() => box.remove(j.id)} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The one line over every screen: what is still on its way, and what needs the person. Put it once beside the navigator. */
export function UploadTray({ box, user, onSaved, open, bottom = 0 }: {
  box: Outbox; /** the account's id; null when signed out; undefined while the app is still reading it */ user: string | null | undefined;
  onSaved?: (group: string) => void; /** opens a screen by the href the save was given */ open: (href: string) => void; /** the height of a tab bar */ bottom?: number;
}) {
  useUploads(box);
  useUploadUser(box, user);
  const { c, look } = useTheme();
  const inset = useSafeAreaInsets();
  const saved = useRef(onSaved);
  useEffect(() => { saved.current = onSaved; });
  useEffect(() => box.onSaved((g) => saved.current?.(g)), [box]);
  const w = box.words;
  const { going, refused, waiting, bad } = box.tray();
  if (!going.length && !refused.length && !waiting.length && !bad.length) return null;
  const line = [going.length ? `${w.tray(going.length)}${going.every((j) => j.error) ? `: ${w.noConnection}` : ''}.` : '', ...waiting.slice(0, 1).map((f) => `${w.saves(f.label)}.`)].filter(Boolean).join(' ');
  const text = { ...look.words, color: c.text, fontSize: type.small };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space.s, right: space.s, bottom: bottom + inset.bottom + space.s, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 560, gap: space.s, padding: space.m, borderRadius: look.corner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
        {line ? <Text accessibilityLiveRegion="polite" style={text}>{line}</Text> : null}
        {refused.map((j) => (
          <View key={j.id} style={{ gap: space.xs }}><Text style={text}>{`${j.name || w.photo(1)}: ${j.error ?? ''}`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Button title={w.retry} kind="quiet" onPress={() => box.retry(j.id)} /><Button title={w.remove} kind="quiet" onPress={() => box.remove(j.id)} /></View></View>
        ))}
        {bad.map((f) => {
          const lost = box.lost(f);
          return (
            <View key={f.id} style={{ gap: space.xs }}><Text style={text}>{`${w.notSaved(f.label)}. ${lost ? w.lost(lost) : f.error ?? ''}`}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Button title={w.open} kind="quiet" onPress={() => open(f.href)} />
                {lost ? <Button title={w.without} kind="quiet" onPress={() => box.saveWithout(f.id)} /> : <Button title={w.again} kind="quiet" onPress={() => box.retry(f.id)} />}
                <Button title={w.discard} kind="quiet" onPress={() => Alert.alert(w.discardSure(f.label), undefined, [{ text: w.keep, style: 'cancel' }, { text: w.discard, style: 'destructive', onPress: () => box.discard(f.id) }])} /></View></View>
          );
        })}
      </View>
    </View>
  );
}

// Voice in the app (REQ-112): "Speak instead of typing" under each long text box and "Fill by voice" on a long form. The
// phone records, the brand's own site turns the clip into words (POST <base>/voice, @almash/kit/dictation), the person reads
// them, and the clip is deleted. Both stay hidden until the site says voice is on (GET <base>/voice), so no button is dead.
// expo-audio is an optional peer: a build without it shows no button.
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Text, View } from 'react-native';
import { MAX_RECORD_SECONDS, joinSpoken } from '../../dictation/core';
import { spokenFields, type Find, type VoiceField } from '../../dictation/spoken';
import { readableFormFiles } from './form-files';
import { space, type, useTheme } from './theme';
import { Button, Card, Note } from './ui';
import { voice } from './voice-slot';

export { FormVoice } from './voice-slot';

const audio = (() => { try { return require('expo-audio') as typeof import('expo-audio'); } catch { return null; } })();
export type VoiceConfig = {
  /** The API base, for example https://brand.example/api/m/v1. */
  base: string;
  /** The app's name, in the microphone message. */
  name: string;
  /** The sign-in of the portal in front; null shows no button. */
  getToken: () => Promise<string | null>;
  headers?: () => Record<string, string>;
};
let conf: VoiceConfig | null = null;
let known: { token: string; on: boolean; at: number } | null = null;

/** Once, in the app's entry file. */
export function startVoice(c: VoiceConfig): void {
  conf = c;
  readableFormFiles(); // the clip leaves as a file in a form
  if (audio?.useAudioRecorder) voice.parts = { Speak: SpeakButton, Fill: VoiceFill };
}
async function send(method: 'GET' | 'POST', token: string, body?: FormData): Promise<{ ok?: boolean; data?: { on?: boolean; text?: string }; error?: string } | null> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), method === 'GET' ? 15_000 : 180_000);
  try {
    const r = await fetch(`${conf!.base}/voice`, { method, body, signal: stop.signal, headers: { accept: 'application/json', authorization: `Bearer ${token}`, ...conf!.headers?.() } });
    return (await r.json().catch(() => null)) as never;
  } catch { return null; } finally { clearTimeout(t); }
}
/** Is voice on for the person signed in? Asked once per sign-in, again after ten minutes. */
function useVoiceOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let here = true;
    void (async () => {
      const token = await conf?.getToken();
      if (!token) return;
      if (!known || known.token !== token || Date.now() - known.at > 600_000) {
        const r = await send('GET', token);
        if (!r) return;
        known = { token, on: r.ok === true && r.data?.on === true, at: Date.now() };
      }
      if (here) setOn(known.on);
    })();
    return () => { here = false; };
  }, []);
  return on;
}

/** App Store rule 5.1.2(i): before the first recording the app says what is sent and to whom, and asks. Allow is kept on this
 *  phone; Not now records nothing and asks again the next time. */
async function mayRecord(): Promise<boolean> {
  const fs = require('expo-file-system') as typeof import('expo-file-system'), kept = new fs.File(fs.Paths.document, 'voice-allowed');
  if (kept.exists) return true;
  const yes = await new Promise<boolean>((done) => Alert.alert('Turn your voice into text with AI?',
    `Your recording goes through ${conf!.name} to an AI service that Cloudflare runs for us, which writes down the words. We do not keep the recording.`,
    [{ text: 'Not now', style: 'cancel', onPress: () => done(false) }, { text: 'Allow', onPress: () => done(true) }], { cancelable: true, onDismiss: () => done(false) }));
  if (yes) try { kept.write('1'); } catch { /* asked again next time */ }
  return yes;
}

type State = 'idle' | 'starting' | 'listening' | 'working';
/** The clip of a recording is never left on the phone. */
const drop = (uri: string | null) => { if (uri) try { const fs = require('expo-file-system') as typeof import('expo-file-system'); new fs.File(uri).delete(); } catch { /* the phone clears its cache */ } };
/** One microphone: starting a second recording ends the first. */
let talking: (() => Promise<void>) | null = null;
/** One recorder: go() starts, go() again stops and turns the clip into words. */
function useSpeech(onWords: (t: string) => void) {
  const recorder = audio!.useAudioRecorder(audio!.RecordingPresets.HIGH_QUALITY!);
  const [state, setState] = useState<State>('idle');
  const [note, setNote] = useState<string | null>(null);
  const at = useRef<State>('idle'), started = useRef(0), words = useRef(onWords), here = useRef(true), clip = useRef<string | null>(null);
  const to = (s: State) => { at.current = s; if (here.current) setState(s); };
  const say = (t: string) => { if (here.current) setNote(t); };
  const quiet = () => audio!.setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
  useEffect(() => { words.current = onWords; });

  const stop = async () => {
    if (at.current !== 'listening') return;
    talking = null; to('working');
    let uri: string | null = null;
    try {
      const seconds = Math.min(MAX_RECORD_SECONDS, Math.max(1, Math.round((Date.now() - started.current) / 1000)));
      await recorder.stop(); await quiet();
      uri = recorder.uri;
      const token = await conf?.getToken();
      if (!uri || !token) { to('idle'); return; }
      const f = new FormData();
      f.append('audio', { uri, name: 'speech.m4a', type: 'audio/mp4' } as unknown as Blob);
      f.append('seconds', String(seconds));
      const r = await send('POST', token, f);
      const text = r?.ok ? String(r.data?.text ?? '').trim() : '';
      if (!r) say('No connection. Type it, or try again with a signal.');
      else if (!r.ok) say(r.error || 'The words could not be made. Type it instead.');
      else if (!text) say('No words were heard. Speak closer to the phone, or type it.');
      else if (here.current) words.current(text);
    } catch { say('The recording failed. Type it instead.'); } finally {
      drop(uri);
      to('idle');
    }
  };
  const last = useRef(stop);
  useEffect(() => { last.current = stop; });
  const start = async () => {
    setNote(null); to('starting');
    try {
      await talking?.();
      if (!(await mayRecord())) { say('Nothing was recorded. Type it instead.'); to('idle'); return; }
      const g = await audio!.requestRecordingPermissionsAsync();
      if (!g.granted) { say(`${conf!.name} cannot use the microphone. Allow it in the phone's Settings, then try again.`); to('idle'); return; }
      await audio!.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!here.current) { void quiet(); drop(recorder.uri); return; }
      recorder.record(); started.current = Date.now(); clip.current = recorder.uri; talking = last.current; to('listening');
    } catch { void quiet(); to('idle'); say('The recording failed. Type it instead.'); }
  };
  // it stops at the limit, and when the person leaves the app or the page
  useEffect(() => { if (state !== 'listening') return; const t = setTimeout(() => void last.current(), MAX_RECORD_SECONDS * 1000); return () => clearTimeout(t); }, [state]);
  useEffect(() => {
    here.current = true;
    const s = AppState.addEventListener('change', (a) => { if (a === 'background') void last.current(); });
    return () => { here.current = false; s.remove(); if (at.current === 'listening') { at.current = 'idle'; talking = null; void quiet(); drop(clip.current); } };
  }, []);
  return { state, note, go: () => (at.current === 'listening' ? stop() : at.current === 'idle' ? start() : undefined) };
}

function Speak({ value, onText, max }: { value: string; onText: (t: string) => void; max?: number }) {
  const m = useSpeech((t) => onText(joinSpoken(value, t, max)));
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }} testID="speak">
      <Button kind="quiet" title={m.state === 'listening' ? 'Stop speaking' : 'Speak instead of typing'} label={m.state === 'working' ? 'Turning your voice into text' : undefined} busy={m.state === 'working' || m.state === 'starting'} onPress={m.go} />
      {m.note ? <Note kind="bad">{m.note}</Note> : null}
    </View>
  );
}
/** Under a long text box. Every multiline Field of the kit has it; a brand's own field adds it. */
export function SpeakButton(p: { value: string; onText: (t: string) => void; max?: number }) { return useVoiceOn() ? <Speak {...p} /> : null; }

function Fill({ fields, onFill }: { fields: readonly VoiceField[]; onFill: (finds: Find[]) => void }) {
  const { c, look } = useTheme();
  const [heard, setHeard] = useState<{ text: string; finds: Find[] } | null>(null);
  const m = useSpeech((t) => setHeard(spokenFields(t, fields)));
  const line = [look.words, { color: c.text2, fontSize: type.small }];
  const names = fields.filter((f) => f.kind !== 'long').slice(0, 3).map((f) => f.label.toLowerCase()).join(', ');
  return (
    <View style={{ gap: space.s, alignItems: 'stretch' }} testID="voice-fill">
      <View style={{ alignItems: 'flex-start' }}><Button kind="quiet" title={m.state === 'listening' ? 'Stop and read it' : 'Fill by voice'} label={m.state === 'working' ? 'Turning your voice into text' : undefined} busy={m.state === 'working' || m.state === 'starting'} onPress={() => { if (m.state === 'idle') setHeard(null); return m.go(); }} /></View>
      {m.state === 'listening' ? <Text accessibilityLiveRegion="polite" style={line}>{`Listening. Say each field and its answer: ${names}. Press Stop when done.`}</Text> : null}
      {m.note ? <Note kind="bad">{m.note}</Note> : null}
      {heard ? (
        <Card>
          <Text style={line}>{`Heard: ${heard.text}`}</Text>
          {heard.finds.length ? heard.finds.map((f) => (
            <View key={f.id} style={{ gap: 2 }}><Text style={line}>{f.label}</Text><Text style={[look.words, { color: c.text, fontSize: type.body }]}>{f.says}</Text></View>
          )) : <Text style={line}>Nothing in it fits this form. Say it again, or type it.</Text>}
          {heard.finds.length ? <Button title="Fill the form" onPress={() => { onFill(heard.finds); setHeard(null); }} /> : null}
          <Button kind="quiet" title="Discard" onPress={() => setHeard(null)} />
        </Card>
      ) : null}
    </View>
  );
}
/** On top of a form with many fields: what was heard is shown first and goes in only when the person says so. */
export function VoiceFill(p: { fields: readonly VoiceField[]; onFill: (finds: Find[]) => void }) { return useVoiceOn() ? <Fill {...p} /> : null; }

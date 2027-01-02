// Where the voice parts (Speak.tsx) plug in to the fields of ui.tsx and the forms of Blocks.tsx. An app that starts no voice
// never loads the recorder, and its fields look as before.
import type { ComponentType } from 'react';
import { joinSpoken } from '../../dictation/core';
import type { Find, VoiceField } from '../../dictation/spoken';

export type VoiceParts = {
  Speak: ComponentType<{ value: string; onText: (t: string) => void; max?: number }>;
  Fill: ComponentType<{ fields: readonly VoiceField[]; onFill: (finds: Find[]) => void }>;
};
export const voice: { parts: VoiceParts | null } = { parts: null };

const KINDS = ['text', 'email', 'number', 'long', 'date', 'select'];
/** "Fill by voice" on top of a form with four or more fields, for the kit's forms and a brand's own. `onFill` gets only what was
 *  heard; words for a long box are added to what is typed there. */
export function FormVoice({ fields, values, onFill }: { fields: readonly VoiceField[]; values: Record<string, unknown>; onFill: (got: Record<string, string>) => void }) {
  const Fill = voice.parts?.Fill, can = fields.filter((f) => KINDS.includes(f.kind));
  if (!Fill || can.length < 4) return null;
  return <Fill fields={can} onFill={(got) => onFill(Object.fromEntries(got.map((f) => [f.id, can.find((x) => x.id === f.id)?.kind === 'long' ? joinSpoken(String(values[f.id] ?? ''), f.value) : f.value])))} />;
}

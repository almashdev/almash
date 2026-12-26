// Where the voice parts (Speak.tsx) plug in to the fields of ui.tsx and the forms of Blocks.tsx. An app that starts no voice
// never loads the recorder, and its fields look as before.
import type { ComponentType } from 'react';
import type { Find, VoiceField } from '../../dictation/spoken';

export type VoiceParts = {
  Speak: ComponentType<{ value: string; onText: (t: string) => void; max?: number }>;
  Fill: ComponentType<{ fields: readonly VoiceField[]; onFill: (finds: Find[]) => void }>;
};
export const voice: { parts: VoiceParts | null } = { parts: null };

import { jsx as _jsx } from "react/jsx-runtime";
import { joinSpoken } from '../../dictation/core';
export const voice = { parts: null };
const KINDS = ['text', 'email', 'number', 'long', 'date', 'select'];
/** "Fill by voice" on top of a form with four or more fields, for the kit's forms and a brand's own. `onFill` gets only what was
 *  heard; words for a long box are added to what is typed there. */
export function FormVoice({ fields, values, onFill }) {
    const Fill = voice.parts?.Fill, can = fields.filter((f) => KINDS.includes(f.kind));
    if (!Fill || can.length < 4)
        return null;
    return _jsx(Fill, { fields: can, onFill: (got) => onFill(Object.fromEntries(got.map((f) => [f.id, can.find((x) => x.id === f.id)?.kind === 'long' ? joinSpoken(String(values[f.id] ?? ''), f.value) : f.value]))) });
}

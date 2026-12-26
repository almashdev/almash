'use client';
import { useState } from 'react';

/** Text a person copies to publish it elsewhere. Where the browser has no clipboard, the text stands there to select. */
export function CopyText({ title, text }: { title?: string; text: string }) {
  const [said, setSaid] = useState('');
  const all = title ? `${title}\n\n${text}` : text;
  return (
    <div>
      <p className="h-msg__body small">{all}</p>
      <p className="row"><button className="btn btn--ghost btn--sm" type="button" onClick={() => { navigator.clipboard?.writeText(all).then(() => setSaid('Copied.'), () => setSaid('Select the text and copy it.')) ?? setSaid('Select the text and copy it.'); }}>Copy</button><span className="small muted" role="status">{said}</span></p>
    </div>
  );
}

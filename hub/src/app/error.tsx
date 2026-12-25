'use client';
import { useState } from 'react';
import { recoverInBrowser } from '../../../packages/kit/src/client-error/recover.ts';

// A page that failed: a page of an older deploy or a busy server reloads once by itself (CarmaCars Release 46); any
// other failure offers Try again.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // decided once, when the error page first draws (an error page is drawn in the browser only)
  const [reloading] = useState(() => recoverInBrowser(error));
  return (
    <main className="h-main">
      <h1>{reloading ? 'Loading the latest version' : 'This page did not load'}</h1>
      <p className="muted">{reloading ? 'One moment, the page reloads by itself.' : 'Please try again. If it keeps happening, tell the owner.'}</p>
      {reloading ? null : <p><button className="btn btn--primary" type="button" onClick={reset}>Try again</button></p>}
    </main>
  );
}

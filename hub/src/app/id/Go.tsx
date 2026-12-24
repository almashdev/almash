'use client';
import { useEffect } from 'react';

/** On to the next address with a full page load: it can end at another website, which a router navigation cannot follow. */
export function Go({ href }: { href: string }) {
  useEffect(() => { window.location.replace(href); }, [href]);
  return <p role="status">You are signed in. <a href={href}>Continue</a></p>;
}

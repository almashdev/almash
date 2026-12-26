import { Fragment } from 'react';
import { linkParts } from './parts';

/** Words a person wrote, with their web addresses as links that open beside the page. */
export function Linked({ children, className = 'underline break-all' }: { children: string; className?: string }) {
  return <>{linkParts(children).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className={className}>{p.text}</a> : <Fragment key={i}>{p.text}</Fragment>))}</>;
}

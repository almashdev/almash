import Link from 'next/link';
import type { ReactNode } from 'react';
import { TIER_LABEL, ago, type AlertTier } from './types.ts';
import { TONE_WORDS, groupPerson, hotOf, type AlertGroup, type FeedAlert } from './person.ts';

// The staff alerts list (REQ-112): one card a person, a line for each alert, and the score, colour band and reasons of a hot
// visitor. For a server page only: the rows carry the marks of `who`, which must not reach the browser (a client page gets
// the cards of `groupPerson`, made on the server); colours come from the tokens in alert-list.css. `acts` adds the brand's own
// buttons to a card (Mark read).
const clockOf = (iso: string, tz: string) => new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz });

export function AlertList({ items, empty, acts, timeZone = 'America/Toronto', now = Date.now() }:
  { items: readonly FeedAlert[]; empty: ReactNode; acts?: (g: AlertGroup) => ReactNode; timeZone?: string; now?: number }) {
  if (!items.length) return <p className="akal-empty" data-testid="alerts-empty">{empty}</p>;
  return (
    <ul className="akal" data-testid="alerts-list">
      {groupPerson(items).map((g) => {
        const many = g.lines.length > 1, hot = g.lines.map(hotOf).filter((h) => h !== null).at(-1);
        return (
          <li key={g.id} data-row={g.id} className={`akal-card${g.unread ? ' is-unread' : ''}${g.tier === 'urgent' ? ' is-urgent' : ''}`} data-testid="alert-item">
            <div className="akal-main">
              <Link prefetch={false} href={g.url || '/'} className="akal-title">{g.unread && <span className="akal-vh">Unread: </span>}{g.title}</Link>
              {many && <span className="akal-n">{g.lines.length} alerts in a row</span>}
              {hot && (
                <div className={`akal-hot akal-hot--${hot.tone}`} data-testid="alert-hot">
                  <p className="akal-score"><b>{hot.score}</b><span aria-hidden="true">/100</span><span className="akal-vh"> out of 100,</span> <span className="akal-band">{TONE_WORDS[hot.tone]}</span>
                    <span className="akal-meter" aria-hidden="true"><span style={{ width: `${hot.score}%` }} /></span></p>
                  {hot.reasons.length > 0 && <ul className="akal-why" aria-label="Why this visitor is hot">{hot.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                </div>)}
              {many ? (
                <ol className="akal-lines" aria-label={`${g.lines.length} alerts, oldest first`}>
                  {g.lines.map((l) => <li key={l.id} data-row={l.id === g.id ? undefined : l.id}><time dateTime={l.created_at}>{clockOf(l.created_at, timeZone)}</time><span><b>{l.title}</b> {hotOf(l) ? null : l.body}</span></li>)}
                </ol>) : g.body && !hot && <p className="akal-body">{g.body}</p>}
              <p className="akal-meta">{g.tier && <span className={`akal-tier akal-tier--${g.tier}`}>{TIER_LABEL[g.tier as AlertTier] ?? g.tier}</span>}<time dateTime={g.created_at}>{ago(g.created_at, now)}</time></p>
            </div>
            {acts && <div className="akal-acts">{acts(g)}</div>}
          </li>);
      })}
    </ul>);
}

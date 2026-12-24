// The editor of a person's own page (REQ-115). Server component: one action gets `do` (save, publish, unpublish, domain) and the fields;
// the brand stores the photo itself (kit storage) and passes the key on, and shows a refusal of the database in `message`.
import { pagePath, suggestHandle, type PageItem, type PersonalPageMine } from './model.ts';
import { verifyName } from './domains.ts';

export interface PersonalPageEditorProps {
  mine: PersonalPageMine;
  /** The brand's site, for the address shown before the handle: https://example.com */
  origin: string;
  /** The person's name on file, for the first save. */
  name: string;
  /** Everything the person may put on the page. */
  choices: PageItem[];
  itemsTitle: string;
  action: (fd: FormData) => void | Promise<void>;
  /** Where an own domain points (CNAME), a DNS-only name of the brand. */
  cnameTarget: string;
  upgradeHref: string;
  message?: { ok: boolean; text: string } | null;
}
export function PersonalPageEditor({ mine, origin, name, choices, itemsTitle, action, cnameTarget, upgradeHref, message }: PersonalPageEditorProps) {
  const g = mine.page, d = g?.domain, host = origin.replace(/^https?:\/\//, '');
  if (!mine.on) return <p className="akpp-note">Personal pages are switched off right now.</p>;
  return (
    <div className="akpp akpp-edit" data-testid="personal-page-editor">
      {message ? <p className="akpp-note" role={message.ok ? 'status' : 'alert'}>{message.text}</p> : null}
      {g?.taken_down ? <p className="akpp-note" role="alert">Your page was taken down: {g.taken_down_reason}</p> : null}
      {g ? (
        <div className="akpp-state"><p>{g.live ? <>Your page is live at <a href={`${origin}${pagePath(g.handle)}`}>{host}{pagePath(g.handle)}</a>.</> : 'Your page is not published yet.'}</p>
          {g.taken_down ? null : <form action={action}><input type="hidden" name="do" value={g.status === 'live' ? 'unpublish' : 'publish'} /><button type="submit" className={`akpp-btn${g.status === 'live' ? ' akpp-btn--quiet' : ''}`}>{g.status === 'live' ? 'Unpublish' : 'Publish'}</button></form>}
        </div>) : null}
      <form action={action} className="akpp-form">
        <input type="hidden" name="do" value="save" /><input type="hidden" name="photo_key" value={g?.photo_key ?? ''} />
        <label>Name<input name="name" required minLength={2} maxLength={60} defaultValue={g?.name ?? name} /></label>
        <label>Page address<span className="akpp-addr"><span>{host}/p/</span><input name="handle" required minLength={3} maxLength={30} pattern="[a-z0-9](-?[a-z0-9]){2,29}" autoCapitalize="none" spellCheck={false} readOnly={g?.status === 'live'} defaultValue={g?.handle ?? suggestHandle(name)} /></span></label>
        {g?.status === 'live' ? <p className="akpp-hint">Unpublish the page to change its address.</p> : null}
        <label>Headline<input name="headline" maxLength={100} defaultValue={g?.headline ?? ''} /></label>
        <label>About you<textarea name="bio" rows={5} maxLength={800} defaultValue={g?.bio ?? ''} /></label>
        <label>Photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        {choices.length > 0 ? (
          <fieldset><legend>{itemsTitle}</legend>
            <p className="akpp-hint">{mine.item_limit === null ? 'Choose as many as you like.' : <>Choose up to {mine.item_limit}. <a href={upgradeHref}>Show more with a paid plan</a>.</>}</p>
            {choices.map((c) => <label key={c.id} className="akpp-check"><input type="checkbox" name="items" value={c.id} defaultChecked={g?.items.includes(c.id)} /><span>{c.title}</span></label>)}
          </fieldset>) : null}
        <button type="submit" className="akpp-btn">Save</button>
      </form>
      {g ? (
        <section aria-labelledby="akpp-domain"><h2 id="akpp-domain">Your own web address</h2>
          {mine.own_domain ? (
            <form action={action} className="akpp-form"><input type="hidden" name="do" value="domain" />
              <label>Domain<input name="domain" maxLength={253} autoCapitalize="none" spellCheck={false} placeholder="www.example.com" defaultValue={d?.name ?? ''} /></label>
              <button type="submit" className="akpp-btn akpp-btn--quiet">Save the domain</button>
            </form>) : <p>Use your own domain, with no &quot;Powered by&quot; line. <a href={upgradeHref}>See the paid plan</a>.</p>}
          {d ? (
            <div className="akpp-dns"><p>{d.live ? `${d.name} is on.` : d.verified ? `${d.name} is yours. It turns on when your page is live and your plan includes it.` : `Add these two records where you bought ${d.name}. We look every few minutes.`}</p>
              {d.verified ? null : <dl><dt>TXT</dt><dd>{verifyName(d.name)}</dd><dd>{d.token}</dd><dt>CNAME</dt><dd>{d.name}</dd><dd>{cnameTarget}</dd></dl>}</div>) : null}
        </section>) : null}
    </div>);
}

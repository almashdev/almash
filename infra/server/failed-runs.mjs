// One email a day with the automatic GitHub runs that still fail, instead of one email for each failed run (REQ-154).
//   node infra/server/failed-runs.mjs <owner/repo> ...     reads the last days (GH_TOKEN), prints one line for each fault
// A fault is a scheduled job, a run on the main branch or a release whose newest finished run failed. A run that failed and
// then passed is no fault. A check of a pull request and a picture or film tool belong to the one who started them.
import { pathToFileURL } from 'node:url';

const BY_HAND = /\/(ci|deploy[\w-]*|release[\w-]*|server-[\w-]+)\.ya?ml$/;
// CarmaCars starts its nightly jobs and its releases by hand-over on the live branch, release/<train>
const live = (r) => r.event === 'workflow_dispatch' && r.head_branch?.startsWith('release/');
const counts = (r, main) => live(r) || r.event === 'schedule' || (r.head_branch === main && (r.event === 'push' || (r.event === 'workflow_dispatch' && BY_HAND.test(r.path))));
const ENDED = new Set(['success', 'failure', 'timed_out', 'startup_failure']);

/** The faults of one repository: runs newest first or not, `main` its default branch. */
export function faults(repo, runs, main, now = new Date()) {
  const jobs = new Map();
  for (const r of runs.filter((x) => x.status === 'completed' && ENDED.has(x.conclusion) && counts(x, main)).sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    // one server job is not another: its title names the business and the job
    const key = r.path + (r.event === 'workflow_dispatch' && !live(r) ? ` ${r.display_title}` : '');
    if (!jobs.has(key)) jobs.set(key, []);
    jobs.get(key).push(r);
  }
  const out = [];
  for (const list of jobs.values()) {
    if (list[0].conclusion === 'success') continue;
    // a job with a schedule stays on the list while it fails; a release or a push is told once, in the next email
    if (list[0].event !== 'schedule' && !live(list[0]) && now - new Date(list[0].created_at) > 24 * 36e5) continue;
    const good = list.findIndex((r) => r.conclusion === 'success');
    const failed = good < 0 ? list : list.slice(0, good);
    const name = list[0].event === 'workflow_dispatch' && !live(list[0]) ? list[0].display_title : list[0].name;
    out.push({ repo, name, times: failed.length, since: failed.at(-1).created_at, url: list[0].html_url });
  }
  return out;
}
const day = (t) => new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const line = (f) => `${f.repo.split('/')[1]}: ${f.name} failed ${f.times === 1 ? 'once' : `${f.times} times`}, since ${day(f.since)}: ${f.url}`;

async function api(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'failed-runs' }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${path.split('?')[0]}`);
  return r.json();
}
async function read(repo) {
  const main = (await api(`repos/${repo}`)).default_branch;
  const runs = [];
  // nine days of schedules, so a weekly job that failed stays on the list until it runs well
  for (const [q, days] of [['event=schedule', 9], [`branch=${encodeURIComponent(main)}`, 2], ['event=workflow_dispatch', 2]]) {
    const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 19) + 'Z';
    for (let page = 1; page <= 10; page++) {
      const got = (await api(`repos/${repo}/actions/runs?${q}&created=%3E${from}&per_page=100&page=${page}`)).workflow_runs;
      runs.push(...got);
      if (got.length < 100) break;
    }
  }
  return faults(repo, [...new Map(runs.map((r) => [r.id, r])).values()], main);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const repo of process.argv.slice(2)) {
    // a repository that cannot be read is a fault too, never silence
    try { for (const f of await read(repo)) console.log(line(f)); } catch (e) { console.log(`${repo.split('/')[1]}: its runs could not be read (${e.message})`); }
  }
}

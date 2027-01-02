// Says which jobs the simulation runs: one for each build and group of people. ONLY or "[sim: ajar|hub]" in the commit message
// picks builds ("ajar", or a part of one: "ajar/admin", ".*/visitor"), "[sim: .*]" all. A push that does not ask for any runs none (only the tool's own test); the night runs all of them.
const supa = { image: 'supabase/postgres:17.6.1.003', auth: 'scram-sha-256' }; const plain = { image: 'postgres:17', auth: 'trust' };
// minutes: the parts that need longer than the rest for one person on one size (they ran out on Jan 1 2027). A part "staff-x" is also picked by "staff".
const site = (repo, pg, parts, minutes) => ({ repo, folder: 'build', ...pg, parts, minutes });
const BUILDS = {
  ajar: site('ajar', supa, { visitor: 'visitor', customers: 'renter|lister|newcomer|investor', admin: 'admin', staff: 'support|trust_safety|finance|marketing' }),
  zillions: site('zillions', plain, { visitor: 'visitor', customers: 'customer|shop|investor', admin: 'admin', staff: 'sales|support|production|finance' }, { visitor: 35 }),
  adrunners: site('adrunners', plain, { visitor: 'visitor', customers: 'customer|distributor|investor', admin: 'admin', staff: 'sales|operations|finance' }),
  tokenrocket: site('tokenrocket.ca', supa, { visitor: 'visitor', customers: 'client|investor', admin: 'admin', staff: 'sales|delivery|finance' }),
  buyback: site('buybackprogram.ca', supa, { visitor: 'visitor', customers: 'seller|business|investor', admin: 'admin', staff: 'sales|intake|finance' }),
  cleanguys: site('cleanguys', plain, { visitor: 'visitor', customers: 'client|crew|subcontractor|investor', admin: 'admin', staff: 'sales|dispatch|finance' }, { admin: 50, staff: 50 }),
  boook: site('boook.ca', supa, { visitor: 'visitor', customers: 'guest|owner|investor', admin: 'admin', staff: 'sales|guest_support|operations|finance|crew' }),
  piggybank: site('piggybank', plain, { visitor: 'visitor', customers: 'cardholder|newcomer|business', admin: 'super_admin|admin', 'staff-support': 'support', 'staff-growth': 'growth', others: '(?!visitor$|cardholder$|newcomer$|business$|super_admin$|admin$|support$|growth$).*' }, { 'staff-support': 15 }),
  hub: { repo: '', folder: 'hub', ...plain, parts: { admin: 'owner|admin', staff: 'sales|service|finance|field|nobody' } },
  almash: { repo: '', folder: 'site', ...plain, parts: { all: '.*' } }
};
const said = process.env.EVENT === 'push' ? /\[sim:\s*([^\]]*)\]/.exec(process.env.MESSAGE ?? '')?.[1] : ''; const only = new RegExp(`^(${process.env.ONLY || said || (process.env.EVENT === 'push' ? 'none' : '.*')})$`);
const ORDER = ['customers', 'all', 'staff', 'admin', 'others', 'visitor']; // a little of every build first
const short = /\[minutes:\s*(\d+)\]/.exec(process.env.MESSAGE ?? '')?.[1]; // "[minutes: 2]" in the message: a short run while the tool changes, for every part
const usual = Number(process.env.MINUTES || (process.env.EVENT === 'schedule' ? 8 : 18)); const group = (part) => part.split('-')[0];
const jobs = Object.entries(BUILDS).flatMap(([build, { parts, minutes = {}, ...o }]) => Object.entries(parts).filter(([part]) => [build, `${build}/${part}`, `${build}/${group(part)}`].some((x) => only.test(x)))
  .map(([part, people]) => ({ build, part, people, plan: Object.values(parts).join('|'), minutes: Number(short) || Math.max(usual, minutes[part] ?? 0), ...o }))).sort((a, b) => ORDER.indexOf(group(a.part)) - ORDER.indexOf(group(b.part)));
console.log(`jobs=${JSON.stringify(jobs)}`);

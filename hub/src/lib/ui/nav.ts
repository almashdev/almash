// The portal's pages in groups, by what this person may open. Pure: the unit test checks that every page is in the menu.
export interface NavItem { href: string; text: string; count?: string; words?: string }
export interface NavGroup { title: string; items: NavItem[] }
export interface May { owner: boolean; admin: boolean; money: boolean; growth: boolean }

export function navGroups(may: May): NavGroup[] {
  const i = (href: string, text: string, words?: string, count?: string): NavItem => ({ href, text, words, count });
  const groups: Array<[string, Array<NavItem | false>]> = [
    ['Work', [i('/today', 'Today', 'home start brands health'), i('/waiting', 'People waiting', 'leads requests chats messages unanswered reply', 'waiting'), i('/inbox', 'Inbox', 'approve approvals social posts decide', 'approvals'), i('/todos', 'To-dos', 'tasks todo', 'mine'), i('/alerts', 'Alerts', 'problems warnings', 'unseen_alerts'), i('/unanswered', 'Unanswered', 'waiting late'), i('/search', 'Search', 'find')]],
    ['Customers', [i('/leads', 'Leads', 'sales enquiries cold'), i('/orders', 'Orders', 'bookings jobs rentals'), i('/people', 'Customers', 'people person'), i('/visitors', 'Visitors', 'live site map'), i('/phone', 'Phone', 'calls texts quo')]],
    ['Money and growth', [may.money && i('/money', 'Earnings', 'money revenue goals payouts csv'), may.admin && i('/week', 'The week', 'weekly summary'), i('/reports', 'Reports', 'numbers counts'), may.growth && i('/growth', 'Growth', 'promos listings links')]],
    ['Team', [i('/meeting', 'Staff meeting', 'call deck'), may.admin && i('/hiring', 'Hiring', 'candidates applicants roles'), i('/agents', 'Agents', 'ai'), i('/activity', 'Activity', 'history log'), i('/whats-new', "What's new", 'updates'), i('/bug-reports', 'Bug reports', 'problem')]],
    ['Set up', [may.admin && i('/admin', 'Business admin', 'settings brand'), may.owner && i('/staff', 'Staff', 'access roles invite sessions'), may.owner && i('/businesses', 'Businesses', 'keys health backups sync'), may.owner && i('/cards', 'Cards', 'brand numbers'), may.owner && i('/reply-channels', 'Reply channels', 'texts answer'),
      may.owner && i('/audit', 'Audit', 'log chain'), i('/preferences', 'My settings', 'notifications digest devices sign out'), i('/welcome', 'Welcome', 'agreement academy onboarding')]]
  ];
  return groups.map(([title, items]) => ({ title, items: items.filter((x): x is NavItem => !!x) }));
}

/** Pages whose name or words hold every word typed; the page of that very name first, then names that start with it. */
export function findPages(items: NavItem[], q: string): NavItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = items.filter((i) => words.every((w) => `${i.text} ${i.words ?? ''}`.toLowerCase().includes(w)));
  const want = q.trim().toLowerCase(), rank = (i: NavItem) => { const t = i.text.toLowerCase(); return t === want ? 0 : t.startsWith(want) ? 1 : 2; };
  return hit.sort((a, b) => rank(a) - rank(b));
}

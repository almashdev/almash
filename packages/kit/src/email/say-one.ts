// One thing is "1 day", never "1 days". A template writes the number and a plural word; the words are put right here, on
// the one road every email takes (joinDue), so a template nobody tried with a 1 still reads right (REQ-156).
const THINGS = ('days hours minutes weeks months years nights points posts pieces jobs orders cards updates sections lessons devices shops listings listers rentals '
  + 'requests items photos messages emails texts files guests stays runs doors slots drops leads offers quotes confirmations friends visits tickets reviews '
  + 'products designs codes documents projects milestones invoices payments payouts refunds places routes bookings questions answers people').split(' ').join('|');
const BETWEEN = 'new|open|more|other|business|print|academy|draft|live|network|money|free|unread|late|paid|approved|Zillions|Rewards|star|extra|team|working|booked|unpaid';
/** "January 1 hours" and "Step 1 points" speak of a date or a place in a row, not of one thing. */
const ROW = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Step|Day|Line|Version|Part|No\\.|Number|Phase|Level|Week|Month';
const ONE = new RegExp(`(?<![\\w.,$:/#=-])(?<!\\b(?:${ROW}) )1 ((?:(?:${BETWEEN}) ){0,2})(${THINGS})\\b( are| have| were| do)?(?![\\w'’-]|&#39;)`, 'g');
const VERB: Record<string, string> = { are: 'is', have: 'has', were: 'was', do: 'does' };
const single = (w: string): string => (w === 'people' ? 'person' : w === 'queries' ? 'query' : w.replace(/s$/, ''));

const commas = (n: string): string => n.replace(/\B(?=(\d{3})+$)/g, ',');

export function sayOne(s: string): string {
  return s
    .replace(/\b(\d[\d,]*) ((?:[a-z]+ )?)([a-z]+)\(s\)/gi, (_, n: string, a: string, w: string) => `${n} ${a}${w}${n === '1' ? '' : 's'}`)
    .replace(ONE, (_, a: string, w: string, v?: string) => `1 ${a}${single(w)}${v ? ` ${VERB[v.trim()]}` : ''}`)
    // $2000.00 is $2,000.00, 12000.00 CAD is 12,000.00 CAD and 1480 points are 1,480 points; coin amounts stay as they are, people copy them
    .replace(/(\$)(\d{4,})(?=(?:\.\d\d)?(?![\w.]*\d))/g, (_, a: string, n: string) => a + commas(n))
    .replace(/(?<![\w.,$:/#=-])(?<!\b(?:[Ii]n|[Ff]rom|is|[A-Z][a-z]+) )(\d{4,})(?=(?:\.\d\d)? (?:CAD|USD)\b| (?:[A-Z][a-z]+ ){0,2}points\b)/g, (_, n: string) => commas(n))
    // a reason that ends in its own full stop, put before the full stop of the sentence
    .replace(/([\w)"'])\.\.(?=\s|$|<)/g, '$1.').replace(/([?!])\.(?=\s|$|<)/g, '$1');
}
/** The three parts of one email, put right. */
export const tidyEmail = <T extends { subject: string; html: string; text: string }>(m: T): T => ({ ...m, subject: sayOne(m.subject), html: m.html.replace(/<[^>]*>|[^<]+/g, (x) => (x.startsWith('<') ? x : sayOne(x))), text: sayOne(m.text) });

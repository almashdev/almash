# @almash/kit/list

Find, filter and sort above every staff list, from the rows the page already loaded (REQ-112). A business wires its one table; pages change nothing.

```tsx
import { listData, type ListOptions } from '@almash/kit/list';
import { ListRows, ListTools } from '@almash/kit/list/tools';

export function Table({ head, children, list }: { head: string[]; children: ReactNode; list?: ListOptions }) {
  return <ListTools data={listData(children, head, { say: (s) => STATUS_WORD[s], ...list })}>
    <div className="scroll"><table><thead>...</thead><tbody><ListRows /></tbody></table></div>
  </ListTools>;
}
```

- The bar shows from 8 rows on. A list whose rows hold open fields (a tick box, an amount) never gets it: a hidden row would lose what was typed.
- Filters come from the headings Status, Type, Role, Source and the like (`list={{ filters: ['Shop'] }}` names others), when the column holds 2 to 12 short values.
- The sort comes from the times in the rows (a column When, Date, Sent, Received and the like). A list whose times only go down opens as Newest first; any other keeps its own order, "Usual order", and offers the rest. `list={{ order: 'newest' }}` is for a list that shows no times.
- `list={{ cap: 300 }}` when the read has a limit that is not a round number: the bar then says that only the first ones are loaded.
- `list={{ find: false }}` where the page has a search of its own; `list={{ sort: false, filters: [] }}` where it orders and filters by itself; `list={{ tools: false }}` where it also has filters, or pages of rows.
- A page with two tables under the same headings gives each its own `id`.

The sort is remembered per person: apply `sql/list-sorts.sql.tmpl`, put `<SortPrefs saved={savedSorts(await rpc('list_sorts', { p_person: me.id }))}>` in the staff layout, and `POST = listSortRoute({ who, save })` in `app/api/list-sort/route.ts`. The filters stay on the device; typed words are kept nowhere. Styles: `@almash/kit/list/list.css`.

A site that draws its tables page by page wraps each one: `<Listed id="orders" by={rows.map((r) => ({ Name: r.name, Status: r.status, Added: r.day }))}><table>...</table></Listed>` (`@almash/kit/list/listed`). `by` can be left out when the cells carry `data-l`.

A table whose first cell says Total keeps its rows as they are: it is a report. A row with a form or a field in it is hidden, not taken away, when a filter leaves it out, so nothing typed is lost.

An alert about one row of a list opens that row (REQ-156): its address is `/staff/approvals?on=<the row's id>`, and the row's React `key` is that id. The row comes first, outlined and in view, past any filter kept on the device; when no list holds it any more, a line says so. Nothing to wire where the layout has `SortPrefs`. A page that draws its own rows puts `data-row={id}` on them, and a customer's portal renders `<RowAsked />` above its pages.

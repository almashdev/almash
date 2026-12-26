import { jsx as _jsx } from "react/jsx-runtime";
import { Children, cloneElement, isValidElement } from 'react';
import { listData } from "./model.js";
import { ListRows, ListTools } from "./ListTools.js";
/** The part of the page with <ListRows/> in place of the rows, and the rows. Null: no table or list in it. */
function open(node) {
    if (!isValidElement(node))
        return null;
    const el = node, kids = [el.props.children].flat();
    if (el.type === 'tbody' || el.type === 'ul' || el.type === 'ol')
        return { drawn: cloneElement(el, {}, _jsx(ListRows, {})), rows: Children.toArray(kids) };
    for (const [i, k] of kids.entries()) {
        const got = open(k);
        if (got)
            return { drawn: cloneElement(el, {}, ...kids.map((x, j) => (j === i ? got.drawn : x))), rows: got.rows };
    }
    return null;
}
/** Find, filter and sort around a table or a list as the page draws it, for a site without one Table of its own: the first
 *  <tbody>, <ul> or <ol> inside keeps its look and gets its rows from the tools. The columns are the data-l of the cells.
 *  `by` says each row in columns, in the order of the rows, where the cells do not: a list, or a cell that holds a status and
 *  more. Its first column is the name (A to Z); one called Added, Received, Date or the like is the time. */
export function Listed({ children, by, ...list }) {
    const { drawn, rows } = open(children) ?? { drawn: children, rows: [] };
    const first = rows[0], heads = isValidElement(first) ? Children.toArray(first.props.children).map((c) => (isValidElement(c) ? c.props['data-l'] ?? '' : '')) : [];
    let data = listData(rows, heads.some(Boolean) ? heads : [], list);
    if (data.tools && by?.length && by.length === rows.length) {
        const said = listData(by.map((r, i) => _jsx("tr", { children: Object.values(r).map((v, j) => _jsx("td", { children: String(v ?? '').replaceAll('_', ' ') }, j)) }, i)), Object.keys(by[0]), list);
        data = { ...data, filters: said.filters, sorts: said.sorts, def: said.def, items: data.items.map((x, i) => { const s = said.items[i]; return { ...x, t: `${x.t} ${s.t}`, n: s.n, d: s.d, f: s.f }; }) };
    }
    return _jsx(ListTools, { data: data, children: drawn });
}

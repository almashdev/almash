'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment, Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { parseSort, sortItems, SORT_LABEL } from "../sort/sort.js";
function useSort(def) {
    const sp = useSearchParams();
    return parseSort(sp.get('sort')) ?? def;
}
function Rows({ items, def }) {
    const sort = useSort(def);
    return _jsx(_Fragment, { children: sortItems(items, sort, (i) => i.v).map((i) => _jsx(Fragment, { children: i.node }, i.k)) });
}
/** The table body in the chosen order. The first paint (and a browser without the address) keeps the server's order. */
export function SortedBody({ items, def }) {
    return (_jsx("tbody", { role: "rowgroup", children: _jsx(Suspense, { fallback: items.map((i) => _jsx(Fragment, { children: i.node }, i.k)), children: _jsx(Rows, { items: items, def: def }) }) }));
}
function Select({ options, def, label }) {
    const sp = useSearchParams();
    const path = usePathname();
    const router = useRouter();
    const value = parseSort(sp.get('sort')) ?? def ?? options[0];
    const change = (v) => {
        const q = new URLSearchParams(sp.toString());
        q.set('sort', v);
        router.replace(`${path}?${q.toString()}`, { scroll: false });
    };
    return (_jsxs("label", { className: "adm-sort small", children: [_jsx("span", { className: "muted", children: label }), ' ', _jsx("select", { className: "select select--sm", value: value, onChange: (e) => change(e.target.value), "data-testid": "sort-select", "aria-label": label, children: options.map((o) => _jsx("option", { value: o, children: SORT_LABEL[o] }, o)) })] }));
}
/** The sort control above a list: a select of the sorts the list offers; the choice goes to ?sort= only. */
export function SortSelect({ options, def = null, label = 'Sort' }) {
    if (!options.length)
        return null;
    return _jsx(Suspense, { fallback: null, children: _jsx(Select, { options: options, def: def, label: label }) });
}

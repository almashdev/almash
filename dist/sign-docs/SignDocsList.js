import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { STATE_WORD, stateLine } from "./model.js";
/** The documents, newest first: the title, who signs, the state and the last step. One block per row on a phone. */
export function SignDocsList({ rows, words }) {
    if (!rows.length)
        return _jsx("p", { className: "sd sd-card sd-note", children: "No documents yet. Upload a PDF above to send the first one." });
    return (_jsx("div", { className: "sd sd-tablebox", children: _jsxs("table", { className: "sd-table", "aria-label": "Documents to sign", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Document" }), _jsx("th", { scope: "col", children: "Who signs" }), _jsx("th", { scope: "col", children: "State" }), _jsx("th", { scope: "col", children: "Last step" })] }) }), _jsx("tbody", { children: rows.map((d) => (_jsxs("tr", { "data-testid": "doc-row", children: [_jsxs("td", { children: [_jsx("a", { href: `${words.base}/${d.id}`, children: d.title }), " ", _jsx("span", { className: "sd-small", children: d.number })] }), _jsx("td", { children: d.signers.map((s) => s.name).join(', ') }), _jsx("td", { children: _jsx(SignState, { state: d.state }) }), _jsx("td", { children: stateLine(d, words.timeZone) })] }, d.id))) })] }) }));
}
export const SignState = ({ state }) => _jsx("span", { className: "sd-state", "data-state": state, children: STATE_WORD[state] });

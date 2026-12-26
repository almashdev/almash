import { maskPersonal } from "../db/friendly.js";
/** What failed, for the job log and the self-healing engine: the error's class and the start of its message, with
 *  addresses, numbers, link queries and long keys masked. The engine's known fixes are matched on these words. */
export function errorText(e) {
    if (!(e instanceof Error))
        return 'error';
    const m = maskPersonal(e.message)
        .replace(/\?[^\s'")]+/g, '?[query]')
        .replace(/\b(password|passwd|secret|token|api[-_ ]?key|authorization|bearer)\b(\s*[=:]\s*|\s+)\S+/gi, '$1$2[hidden]')
        .replace(/[A-Za-z0-9_+/=-]{24,}/g, '[key]')
        .replace(/\s+/g, ' ').trim();
    return (m ? `${e.name}: ${m}` : e.name).slice(0, 200);
}

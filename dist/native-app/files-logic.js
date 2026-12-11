// Files in the native app (REQ-094): pure helpers with no React Native import, so they run under node --test. The native
// parts are in rn/files.ts: the document picker for uploads, the cache and the share sheet for downloads.
export const isPicked = (v) => !!v && typeof v === 'object' && v.picked === true && typeof v.uri === 'string';
export const hasFile = (values) => Object.values(values).some(isPicked);
/** Why a picked file cannot go, in plain words, or null. The server checks again (type from the bytes, size). */
export function pickProblem(size, maxBytes, mime, accept) {
    const pdf = accept === 'application/pdf';
    if (size <= 0)
        return 'That file is empty. Choose another one.';
    if (size > maxBytes)
        return `The file is over ${Math.round(maxBytes / 1024 / 1024)} MB. Choose a smaller ${pdf ? 'PDF' : 'file'}.`;
    if (pdf && mime && mime !== 'application/pdf')
        return 'Only PDF files can be uploaded.';
    return null;
}
/** The size of a picked file for the form: "2.4 MB" or "180 KB". */
export const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** The multipart parts of a form with a file: text as text (a ticked switch is "on", like a web form), the file by its uri. */
export function uploadParts(values) {
    const out = [];
    for (const [k, v] of Object.entries(values)) {
        if (isPicked(v))
            out.push([k, { uri: v.uri, name: safeName(v.name), type: v.mime || 'application/octet-stream' }]);
        else if (v === true)
            out.push([k, 'on']);
        else if (typeof v === 'string' || typeof v === 'number')
            out.push([k, String(v)]);
    }
    return out;
}
/** A name safe to keep in the app's cache: letters, digits, dot, dash and underscore. */
export function safeName(name) {
    const n = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-100);
    return n || 'file';
}
/** The iPhone's type id for the share sheet. */
export const utiOf = (mime) => ({ 'application/pdf': 'com.adobe.pdf', 'text/csv': 'public.comma-separated-values-text' }[mime.split(';')[0].trim()]);

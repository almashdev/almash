import { isLinkToken, linkTokenHash, newLinkToken } from "../payments/paylink.js";
import { CONSENT_TEXT, prepareContent, sha256Hex, signatureCheck } from "./content.js";
import { agreementPdf, appendCertificate } from "./pdf.js";
export const esignDb = (repo, schema = 'app') => ({ rpc: (fn, args) => repo.rpc(fn, args, { schema }) });
/** Ask one person to sign the current version. The token is returned once, to send; the database keeps its hash. */
export async function createSignRequest(db, i) {
    const a = await db.rpc('agreement_current', { p_kind: i.kind });
    if (!a)
        throw new Error(`There is no published agreement of kind ${i.kind}.`);
    const { contentSha256 } = await prepareContent(a, i.fields, i.footer); // refuses a text with an unfilled field
    const token = newLinkToken();
    const id = await db.rpc('sign_request_create', { p_staff: i.staffId ?? null, p: { token_sha256: await linkTokenHash(token), agreement_version_id: a.id, subject: i.subject, party_id: i.partyId ?? null,
            signer_name: i.signerName, signer_email: i.signerEmail ?? null, fields: { ...(i.fields ?? {}), ...(i.footer ? { _footer: i.footer } : {}) }, content_sha256: contentSha256, expires_in: i.expiresIn ?? null } });
    return { id, token, contentSha256, version: a.version };
}
/** The sign page's facts by token, with the blocks to show. Null for anything that is not a link. The blocks are built
 *  again from the stored text and values and checked against the stored key: a mismatch is never shown for signing. */
export async function signPage(db, token) {
    if (!isLinkToken(token))
        return null;
    const f = await db.rpc('sign_request_facts', { p_token_sha256: await linkTokenHash(token) });
    if (!f)
        return null;
    const { _footer, ...fields } = f.fields;
    const c = await prepareContent(f.agreement, fields, _footer);
    if (c.contentSha256 !== f.content_sha256)
        throw new Error('This document does not match what was sent for signing. Ask for a new link.');
    return { ...f, fields, blocks: c.blocks };
}
export async function completeSignature(db, token, facts, i) {
    if (!isLinkToken(token))
        return { ok: false, message: 'This link is not valid.' };
    const check = signatureCheck({ method: i.method, signedName: i.signedName, signerName: facts.signer_name, consent: i.consent, drawnKey: i.drawnKey });
    if (!check.ok)
        return check;
    const r = await db.rpc('sign_complete', { p_token_sha256: await linkTokenHash(token), p: { method: i.method, signed_name: i.signedName, drawn_key: i.drawnKey ?? null,
            consent: true, consent_text: CONSENT_TEXT, content_sha256: i.contentSha256, ip: i.ip ?? null, user_agent: i.userAgent ?? null } });
    return { ok: true, signatureId: r.signature_id, evidenceSha256: r.evidence_sha256 };
}
const whenUtc = (iso) => `${new Date(iso).toISOString().replace('T', ' ').slice(0, 19)} UTC`;
/** Render, store and file the signed copy of one request: the text, the signature line, the certificate. The file's
 *  key carries its own hash, so the same signature always files the same key and a retry stores nothing new. */
export async function fileSignedCopy(db, store, requestId, o = {}) {
    const c = await db.rpc('sign_certificate', { p_request: requestId });
    if (!c?.signature || c.status !== 'signed')
        throw new Error('This request has not been signed.');
    const { _footer, ...fields } = c.fields;
    const content = await prepareContent(c.agreement, fields, _footer);
    if (content.contentSha256 !== c.content_sha256)
        throw new Error('The stored text no longer matches what was signed: the signed copy was not made.');
    const signedAt = new Date(c.signature.signed_at), title = `${c.agreement.title}, signed`;
    const base = await agreementPdf(content.blocks, { title, createdAt: signedAt, footer: _footer ?? `${c.agreement.title}, version ${c.agreement.version}` }, [{ party: 'Signed by', name: c.signer_name, signature: c.signature.method === 'drawn' ? 'Drawn signature' : `Typed: ${c.signature.signed_name}`, when: whenUtc(c.signature.signed_at) }]);
    const pdf = await appendCertificate(base, { document: `${c.agreement.title} (version ${c.agreement.version}), ${c.subject}`, contentSha256: c.content_sha256, verifyUrl: o.verifyUrl, at: signedAt,
        signers: [{ name: c.signer_name, email: c.signer_email, method: c.signature.method, signedAt: whenUtc(c.signature.signed_at), ip: c.signature.ip, userAgent: c.signature.user_agent, consentText: c.signature.consent_text,
                openedAt: c.opened_at ? whenUtc(c.opened_at) : null, evidenceSha256: c.signature.evidence_sha256 }] });
    const sha256 = await sha256Hex(pdf);
    const storageKey = `documents/signed/${c.request_id}/${sha256.slice(0, 16)}.pdf`;
    await store.put(storageKey, pdf, 'application/pdf');
    const documentId = await db.rpc('document_add', { p: { kind: `signed_${c.agreement.kind}`, subject: c.subject, storage_key: storageKey, sha256, bytes: pdf.length, content_type: 'application/pdf',
            filename: `${c.agreement.kind}-v${c.agreement.version}-signed.pdf`, sign_request_id: c.request_id } });
    return { documentId, storageKey, sha256 };
}
/** The tick: run the PDF jobs that are due. A handler returns the document it filed (or nothing). A failure is recorded
 *  on that job (the database retries after 1, 2, 5, 15 and 60 minutes) and never stops the others. */
export async function runPdfJobs(db, handlers, limit = 5) {
    const jobs = (await db.rpc('pdf_job_claim', { p_limit: limit })) ?? [];
    const out = { done: 0, failed: 0, errors: [] };
    for (const j of jobs) {
        try {
            const h = handlers[j.kind];
            if (!h)
                throw new Error(`No handler for PDF job kind ${j.kind}.`);
            await db.rpc('pdf_job_done', { p_id: j.id, p_document: (await h(j)) ?? null });
            out.done++;
        }
        catch (e) {
            const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
            out.failed++;
            out.errors.push({ id: j.id, error });
            await db.rpc('pdf_job_failed', { p_id: j.id, p_error: error }).catch(() => undefined);
        }
    }
    return out;
}
/** The handler for the `signed_copy` jobs that app.sign_complete queues. */
export const signedCopyHandler = (db, store, o = {}) => async (job) => (await fileSignedCopy(db, store, job.ref, o)).documentId;

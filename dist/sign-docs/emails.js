/** What each email is for, for the registry of notifications. */
export const SIGN_MAILS = {
    document_to_sign: { trigger: 'Staff send a document to be signed: each signer gets a private link', to: 'signer' },
    document_reminder: { trigger: 'Staff remind a signer (once a day at most)', to: 'signer' },
    document_signed: { trigger: 'Everyone has signed and the signed PDF is ready: sent to each signer', to: 'signer' },
    document_withdrawn: { trigger: 'Staff withdraw a document that somebody had signed: sent to the people who signed', to: 'signer' },
    staff_document_signed: { trigger: 'Everyone has signed and the signed PDF is ready: sent to the staff member who made it', to: 'staff' }
};
export const SIGN_MAIL_SAMPLE = { name: 'Sam Sample', number: 'DOC-1001', title: 'Service agreement', due_on: 'January 19, 2027', note: 'The price was wrong', url: 'https://example.test/sign/sample' };
const short = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s);
export function signMailWords(code, v) {
    const need = (k) => { if (!v[k])
        throw new Error(`${code}: ${k} is missing`); return v[k]; };
    const hi = `Hi ${need('name').split(' ')[0]},`, no = need('number'), title = need('title'), doc = [['Document', title], ['Number', no]];
    switch (code) {
        case 'document_to_sign': return { subject: `Please sign ${no}: ${short(title)}`, preheader: `Read it, fill in your places and sign by ${need('due_on')}.`, heading: 'A document for you to sign',
            paragraphs: [`${hi} please read this document, fill in your places and sign it. It works on a phone or a computer.`], rows: [...doc, ['Sign by', need('due_on')]], button: { label: 'Read and sign', url: need('url') }, note: 'This link is private to you. Please do not forward it. Questions? Reply to this email.' };
        case 'document_reminder': return { subject: `Reminder: please sign ${no}`, preheader: `${short(title)} waits for you until ${need('due_on')}.`, heading: 'Your document is still waiting',
            paragraphs: [`${hi} this document still needs your signature.`], rows: [...doc, ['Sign by', need('due_on')]], button: { label: 'Read and sign', url: need('url') }, note: 'This link is private to you. Not the right person? Reply to this email.' };
        case 'document_signed': return { subject: `Signed: ${no}, ${short(title)}`, preheader: 'The signed copy is ready to download.', heading: 'Signed, thank you',
            paragraphs: [`${hi} everyone has signed, and the signed copy is ready. Its last page is the certificate: who signed, when and how.`], rows: doc, button: { label: 'Download the signed PDF', url: need('url') }, note: 'The link works for 60 days. Save the PDF with your papers.' };
        case 'document_withdrawn': return { subject: `Withdrawn: ${no}, ${short(title)}`, preheader: 'You signed it, but it does not go ahead.', heading: 'This document does not go ahead',
            paragraphs: [`${hi} you signed this document, and we have withdrawn it before everyone signed. It does not bind you or us.`, `Why: ${need('note')}`], rows: doc, note: 'You do not have to do anything. Questions? Reply to this email.' };
        case 'staff_document_signed': return { subject: `Signed: ${no}, ${short(title)}`, preheader: 'The signed PDF is on its page.', heading: 'A document is signed',
            paragraphs: [`${hi} everyone has signed. The PDF and its certificate are on its page.`], rows: doc, button: { label: 'Open the document', url: need('url') } };
    }
}

export const PASSWORD_MIN = 10;
/** Why a password will not do, or nothing. */
export const passwordProblem = (v) => (v.length < PASSWORD_MIN ? `Use at least ${PASSWORD_MIN} characters.` : v.length > 200 ? 'That password is too long.' : '');
/** A document a person of the team can open. */
export const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], DOC_MAX = 10 * 1024 * 1024;
export const stepsOf = (s) => (s.asks_password ? ['details', 'password', 'terms'] : ['details', 'terms']);
/** "Step 2 of 3" */
export const stepLine = (s, at) => `Step ${stepsOf(s).indexOf(at) + 1} of ${stepsOf(s).length}`;
export const STEP_TITLE = { details: 'Check your details', password: 'Choose a password', terms: 'Read and sign the terms' };
/** The words of the pages. A brand passes its name, and any line it says in another way. */
export const claimWords = (brand) => ({
    button: 'Claim this business',
    startTitle: (business) => `Claim ${business}`,
    startLead: `It is free and takes about 3 minutes. We send a link to your work email. Then you check your details, sign the terms, and your ${brand} account is open.`,
    email: 'Your work email', emailHint: 'Use the address on your website, or one at the same domain. Then the link comes at once.', name: 'Your name', send: 'Send me the link',
    answer: 'Thank you. If that address belongs to this business, a link is in its inbox now. Look in the spam folder too. If we cannot tell, a person of our team checks it and answers by email.',
    docTitle: 'No link after a few minutes?', docLead: 'Send one document that shows the business is yours: a business licence, a registration or a bill in its name. Cover any numbers we do not need. Only our team sees it, and we delete it 30 days after our answer.', doc: 'Document (PDF or photo, up to 10 MB)', docSend: 'Send the document', docDone: 'Thank you. We look at it and answer by email.', docFull: 'We have enough documents for this business now. Our team looks at them and answers by email.',
    openTitle: (business) => `${business} on ${brand}`, openLead: 'Your address is confirmed when you press the button. Then you check your details and sign the terms.', open: 'Claim my business', goOn: 'Go on where I left off',
    againTitle: 'Get a new link', againLead: (mail) => `This link was used or is too old. What you filled in is saved. We can send a new link to ${mail}.`, again: 'Send a new link', againDone: 'Done. A new link is on its way to the same address.',
    doneTitle: 'This page is claimed', doneLead: 'Sign in to open your account.', endedTitle: 'This link has ended', endedLead: 'It was used, it is too old, or the page has an owner. If you already have an account, sign in. If not, open your business page and ask for a new link.',
    check: 'Thank you. A person of our team checks this claim first and writes to you by email. A document that shows the business is yours makes it faster: you can send it from the claim form.',
    taken: 'Another person of this business is on these steps now. Our team finds out who runs the page, and writes to you.',
    stop: 'I did not ask for this', stopped: 'Done. We will not write to you about this again.',
    saved: 'Every step is saved. You can leave and come back with the link in our email.', signInWith: 'You sign in with', fixed: 'This is the address you confirmed, so it cannot be changed here.',
    yourName: 'Your name', businessName: 'Business name', phone: 'Business phone (optional)', about: 'What you do, in a few words (optional)', next: 'Save and go on', back: 'Change my details',
    password: 'Password', passwordHint: `At least ${PASSWORD_MIN} characters.`, show: 'Show', hide: 'Hide', agree: 'I run this business or may act for it, and I agree to these terms.', sign: 'Type your full name to sign', finish: 'Sign and open my account', failed: 'That did not work. Check your connection and try again.', working: 'One moment'
});
// ------------------------------------------------------------------ staff: the same rows on the site and in the app
export const PROOF_WORDS = { site_email: 'link to the address on its website', site_domain: 'link to an address at its website\'s domain', invite: 'link in our invitation', call: 'checked by phone', document: 'checked by document' };
export const CLAIM_WORDS = { sent: 'Link sent', check: 'Needs a check', proven: 'On the steps', done: 'Claimed', refused: 'Refused', ended: 'Ended', undone: 'Undone' };
/** One line under the business: who, by which proof, and what holds it up. */
export function claimLine(c) {
    const proof = c.proof ? `${c.proven_at ? 'Proof' : 'Waiting on'}: ${PROOF_WORDS[c.proof]}${c.proof_note ? ` (${c.proof_note})` : ''}` : 'No proof yet';
    return [c.email, c.name, proof, c.status === 'proven' ? `next step: ${c.step === 'details' ? 'their details' : 'the terms'}` : '', c.site_moved && (c.status === 'check' || c.status === 'sent') ? 'its website changed after we listed it, so do not trust the phone number there' : '', c.docs.length ? (c.docs.length === 1 ? 'document sent' : `${c.docs.length} documents sent`) : '', c.reminders ? `${c.reminders} reminder${c.reminders === 1 ? '' : 's'}` : '', c.terms_name ? `terms signed by ${c.terms_name}` : '', c.why === 'second' ? 'a second person for this page' : c.why ?? ''].filter(Boolean).join('. ');
}
/** What staff may do with a claim. `note` is the question the note answers. */
export function claimActs(c, admin) {
    const waits = c.status === 'check' || c.status === 'sent';
    const acts = [
        ...(waits ? [{ do: 'call', label: 'I called the business: send the link', note: c.site_moved ? 'Who answered, at which number, and where did you find it? Not on its website: that changed.' : 'Who answered, at which number from its own website?' }] : []),
        ...(waits && c.docs.length ? [{ do: 'document', label: 'The document is right: send the link', note: 'What does the document show?' }] : []),
        ...(waits ? [{ do: 'refuse', label: 'Refuse', note: 'Why? They are told only that we could not confirm it.', quiet: true }] : []),
        ...(c.status === 'proven' ? [{ do: 'end', label: 'End this claim', note: 'Why?', quiet: true, confirm: `End the claim of ${c.email}? The page is free for another person.` }] : []),
        ...(c.status === 'done' ? [{ do: 'undo', label: 'Undo this claim', note: 'What was wrong?', admin: true, quiet: true, confirm: `Take ${c.business} back from ${c.email}? What they entered on the page is removed, and they are signed out of it.` }] : []),
        // the person deleted the account: the page is free already, and the next claims of it need a check from now on
        ...(c.status === 'ended' && c.done_at ? [{ do: 'undo', label: 'This claim was wrong', note: 'What was wrong?', admin: true, quiet: true, confirm: `Mark this claim of ${c.business} as wrong? From now on a person of our team checks every claim of the page.` }] : [])
    ];
    return acts.filter((a) => admin || !a.admin);
}

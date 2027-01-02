let call = false, customer = false, pay = false, holds = 0, saves = 0, errorUntil = 0;
/** A call rings or runs: the phone part of the app says so. */
export const setAskCall = (on) => { call = on; };
/** A customer holds the device: nothing of the team shows. */
export const setAskQuiet = (on) => { customer = on; };
/** A payment is open (the card form, the wallet's own window): nothing shows until it is done. */
export const setAskPay = (on) => { pay = on; };
/** A save runs: a busy Button of ui.tsx says so. Answers how to let go. */
export function askSaving() { saves++; let on = true; return () => { if (on) {
    on = false;
    saves--;
} }; }
/** A message that something failed just came up: it is read first, as long as the website's error pill stays. */
export const askError = (now = Date.now()) => { errorUntil = now + 6000; };
/** A screen that holds the person: a signature, a handover with its photos. Answers how to let go. */
export function holdAsk() { holds++; let on = true; return () => { if (on) {
    on = false;
    holds--;
} }; }
/** What the person does now. */
export const askBusy = (s, now = Date.now()) => (customer || pay || holds > 0 ? 'hold' : call || (!s.open && (saves > 0 || now < errorUntil)) || s.typing || s.sheet);

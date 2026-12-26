/** One write of these pages: JSON or a form, and always an answer in plain words. */
export async function post(url, body) {
    try {
        const r = await fetch(url, body instanceof FormData ? { method: 'POST', body } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return (await r.json().catch(() => null)) ?? { ok: false, message: 'That did not finish. Try again.' };
    }
    catch {
        return { ok: false, message: 'We could not reach the site. Check your connection and try again.' };
    }
}

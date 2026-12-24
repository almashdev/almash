import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

// Reads a stranger's web page from inside our network. The address comes from open data and the page can redirect, so every
// hop is checked: only http and https on the usual ports, never a private, local or reserved address (checked on the address
// the socket really connects to, so a name that changes its answer cannot slip through), a size limit and a time limit.
const V4: Array<[string, number]> = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]];
const blocked = new BlockList();
for (const [a, n] of V4) blocked.addSubnet(a, n, 'ipv4');
/** True for an address on the public internet. IPv6 only inside 2000::/3, and not the ranges that carry an IPv4 address. */
export function publicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, 'ipv4');
  return v === 6 && /^[23]/i.test(ip) && !/^(2001:0{0,4}:|2001::|2001:db8:|2002:)/i.test(ip);
}
const guardedLookup = ((name: string, options: { all?: boolean }, cb: (e: Error | null, a?: unknown, f?: number) => void) => {
  dnsLookup(name, { all: true }, (e, all) => {
    if (e) return cb(e);
    const ok = all.filter((a) => publicAddress(a.address)).sort((a, b) => a.family - b.family);
    if (!ok.length || ok.length !== all.length) return cb(new Error('refused: not a public address'));
    return options.all ? cb(null, ok) : cb(null, ok[0]!.address, ok[0]!.family);
  });
}) as unknown as typeof dnsLookup;

export interface Page { url: string; status: number; type: string; body: string }
export interface FetchOptions { userAgent: string; timeoutMs?: number; maxBytes?: number; maxHops?: number; accept?: string; /** asked before every hop, the first one excepted */ allow?: (u: URL) => Promise<boolean>; /** read the body whatever its type */ anyType?: boolean; /** tests only */ allowPrivate?: boolean }

function once(u: URL, o: FetchOptions, leftMs: number): Promise<IncomingMessage> {
  return new Promise((ok, no) => {
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return no(new Error('refused: scheme'));
    if (!o.allowPrivate) {
      if (u.port && u.port !== '80' && u.port !== '443') return no(new Error('refused: port'));
      const h = u.hostname.replace(/^\[|\]$/g, '');
      if (isIP(h) || !h.includes('.')) return no(new Error('refused: not a public name'));
    }
    if (u.username || u.password) return no(new Error('refused: sign-in in the address'));
    const req = (u.protocol === 'https:' ? httpsRequest : httpRequest)(u, {
      headers: { 'user-agent': o.userAgent, accept: o.accept ?? 'text/html,application/xhtml+xml;q=0.9', 'accept-language': 'en-CA,en;q=0.9,fr;q=0.7', 'accept-encoding': 'gzip, deflate, br' },
      ...(o.allowPrivate ? {} : { lookup: guardedLookup }), agent: false
    }, ok);
    req.on('error', no); req.on('close', () => no(new Error('closed')));
    req.on('upgrade', (_r, socket) => { socket.destroy(); no(new Error('refused: upgrade')); });
    // a hard limit on the whole request: headers sent a byte at a time never trip an idle limit
    const hard = setTimeout(() => req.destroy(new Error('too slow')), leftMs); req.on('close', () => clearTimeout(hard));
    req.setTimeout(o.timeoutMs ?? 10_000, () => req.destroy(new Error('too slow')));
    req.end();
  });
}
/** One page as text, following up to three redirects. Throws when it is refused, too slow or not reachable. */
export async function guardedFetch(url: string, o: FetchOptions): Promise<Page> {
  let u = new URL(url);
  const until = Date.now() + (o.timeoutMs ?? 10_000) * 2;
  for (let hop = 0; ; hop++) {
    const r = await once(u, o, Math.max(1, until - Date.now())), status = r.statusCode ?? 0, to = r.headers.location;
    if (status >= 300 && status < 400 && to) {
      r.destroy();
      if (hop >= (o.maxHops ?? 3)) throw new Error('too many redirects');
      u = new URL(to, u);
      if (o.allow && !(await o.allow(u))) throw new Error('refused: robots.txt');
      continue;
    }
    const type = String(r.headers['content-type'] ?? '').toLowerCase(), enc = String(r.headers['content-encoding'] ?? '').toLowerCase();
    if (!o.anyType && !/^text\/|html|xml/.test(type)) { r.destroy(); return { url: u.href, status, type, body: '' }; }
    const s = enc === 'br' ? r.pipe(createBrotliDecompress()) : enc === 'gzip' ? r.pipe(createGunzip()) : enc === 'deflate' ? r.pipe(createInflate()) : r;
    const max = o.maxBytes ?? 1_500_000, parts: Buffer[] = []; let size = 0;
    const late = setTimeout(() => { s.destroy(new Error('too slow')); r.destroy(); }, Math.max(1000, until - Date.now()));
    r.on('error', () => s.destroy());
    try {
      for await (const c of s as AsyncIterable<Buffer>) { parts.push(c); size += c.length; if (size > max) break; }
    } catch (e) { if (!size || (e as Error).message === 'too slow') throw e; } finally { clearTimeout(late); r.destroy(); }
    const charset = /charset=["']?([\w-]+)/.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(Buffer.concat(parts).subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8';
    let dec: TextDecoder; try { dec = new TextDecoder(charset); } catch { dec = new TextDecoder(); }
    return { url: u.href, status, type, body: dec.decode(Buffer.concat(parts).subarray(0, max)) };
  }
}

import { isIPv6 } from 'node:net';

/** What one connection is for a rate limit: an IPv4 address, or the /64 of an IPv6 one (one home or one server owns all of it). */
export function connection(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  const [head = '', tail = ''] = ip.toLowerCase().split('%')[0]!.split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const all = ip.includes('::') ? [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return `${all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

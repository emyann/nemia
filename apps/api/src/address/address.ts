/**
 * The addresses the api judges, read by the bind (`port.ts`) and the write guard (`guard.ts`) and by their contracts
 * (`contracts/bind.contract.ts`, `contracts/write-guard.contract.ts`), and the one a one-use link is made under (`reachedAt`): pure, so a
 * contract imports them and no source imports a value of a contract.
 */

/** The address the api listens on where no other is asked for: this machine's loopback. */
export const LOOPBACK = '127.0.0.1';

/** An IPv4 address in dotted decimal, each of its four numbers from 0 to 255 with no leading zero. */
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

/** The characters an IPv6 address is written in: hex digits, colons, and the dots of an IPv4 address at its end. */
const IPV6_TEXT = /^[0-9A-Fa-f:.]+$/;

/**
 * Whether `text` is an IP address: v4 in dotted decimal, or v6 as a URL's host reads one between brackets (WHATWG's parser, global, so
 * this file reaches nothing of the machine). An IPv6 zone (`%eth0`) is none.
 * @param text The text to read, as given: white space around it makes it no address.
 */
export const isAddress = (text: string) => {
  if (IPV4.test(text)) return true;
  if (!text.includes(':') || !IPV6_TEXT.test(text)) return false;
  try {
    return new URL(`http://[${text}]/`).hostname !== '';
  } catch {
    return false;
  }
};

/**
 * The text `value` asks for, its white space left out: blank where it is unset.
 * @param value The setting as read, or undefined where it is unset.
 */
export const asked = (value: string | undefined) => value?.trim() ?? '';

/**
 * The names a write with no token may be addressed to: this machine's loopback, on any port. Such a write is a pairing's alone, every
 * other route needing a token (`needOf`, src/caller/caller.ts), whatever address the api is bound to (`NEMIA_BIND`, port.ts).
 */
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

/**
 * Whether `host` names this machine's loopback, on any port, in any case, the white space around it left out.
 * @param host A host, with or without its port, as a request or a setting names it.
 */
export const loopback = (host: string) => LOOPBACK_HOST.test(host.trim());

/**
 * The name `host` addresses, its port and the white space around it left out, in lower case, without a trailing dot: an IPv6 address
 * kept in its brackets.
 * @param host A host, with or without its port, as a request's `Host` names it.
 */
export const nameOf = (host: string) => {
  const text = host.trim().toLowerCase();
  const name = text.startsWith('[') ? text.slice(0, text.indexOf(']') + 1) : text.replace(/:\d{1,5}$/, '');
  return name.replace(/\.$/, '');
};

/**
 * Whether `host` names one of `names`, the names a store marked exposed is served at besides the loopback, on any port, in any case.
 * @param host A host, with or without its port, as a request's `Host` names it.
 * @param names The names the store is served at, each in lower case with no port, an IPv6 address in brackets.
 */
export const servedAt = (host: string, names: readonly string[]) => {
  const name = nameOf(host);
  return name !== '' && names.includes(name);
};

/** The first value of `header`, a proxy's list (`https, http`) read at its first, the white space around it left out. */
const firstOf = (header: string | undefined) => (header ?? '').split(',')[0]?.trim() ?? '';

/** A host as a header names one: a name or an address, an IPv6 one in brackets, with or without its port. */
const HOST_TEXT = /^(?:[A-Za-z0-9._-]+|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$/;

/**
 * The address a request reached the api by, as its caller typed it: the scheme and the host a proxy in front says it was sent to
 * (`X-Forwarded-Proto`, `X-Forwarded-Host`), each read at its first value, and each the request's own url's where it is absent or does not
 * read as one. An origin, with no path and no slash at its end.
 * @param proto The request's `X-Forwarded-Proto` header, or undefined where it sends none.
 * @param host The request's `X-Forwarded-Host` header, or undefined where it sends none.
 * @param url The request's url, whole, as it reached the api.
 */
export const reachedAt = (proto: string | undefined, host: string | undefined, url: string) => {
  const own = new URL(url);
  const scheme = firstOf(proto).toLowerCase();
  const named = firstOf(host);
  const under = `${scheme === 'https' || scheme === 'http' ? scheme : own.protocol.slice(0, -1)}://`;
  const forwarded = HOST_TEXT.test(named) ? URL.parse(`${under}${named}`) : null;
  return (forwarded ?? new URL(`${under}${own.host}`)).origin;
};

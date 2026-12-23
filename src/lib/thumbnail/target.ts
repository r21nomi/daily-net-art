import { BlockList, isIP } from "node:net";

type Family = "ipv4" | "ipv6";

function subnets(family: Family, ranges: [address: string, prefix: number][]): BlockList {
  const list = new BlockList();
  ranges.forEach(([address, prefix]) => list.addSubnet(address, prefix, family));
  return list;
}

/** IPv4 that is not the public internet: private, shared, loopback, link-local, test, benchmark, multicast, reserved. */
const NON_PUBLIC_V4 = subnets("ipv4", [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3],
]);
/** In IPv6 only global unicast is public. Loopback, link-local, private and IPv4-mapped addresses all lie outside it. */
const GLOBAL_V6 = subnets("ipv6", [["2000::", 3]]);
/** Parts of global unicast that carry an IPv4 address inside (Teredo, 6to4) or are for documentation. */
const NON_PUBLIC_V6 = subnets("ipv6", [["2001::", 32], ["2001:db8::", 32], ["2002::", 16]]);

/** Whether an IP address belongs to the public internet. Anything that is not an IP address is refused. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !NON_PUBLIC_V4.check(address, "ipv4");
  if (family === 6) return GLOBAL_V6.check(address, "ipv6") && !NON_PUBLIC_V6.check(address, "ipv6");
  return false;
}

const PRIVATE_SUFFIXES = [".localhost", ".local", ".internal"];

function isPublicHost(hostname: string): boolean {
  // "localhost." is the same machine as "localhost", and an IPv6 address comes in brackets.
  const host = hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  if (isIP(host)) return isPublicAddress(host);
  return host.includes(".") && !PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * A first check of the address a capture is asked for, to refuse the obvious early
 * with a clear error. It cannot see where a name or a redirect leads: that is
 * enforced for every connection by the guard proxy (`guard-proxy.ts`).
 * `new URL` already turns `http://2130706433` and similar spellings into a dotted address.
 */
export function isCapturableUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return (protocol === "http:" || protocol === "https:") && isPublicHost(hostname);
}

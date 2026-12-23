import { lookup } from "node:dns/promises";
import { connect, createServer, isIP, type AddressInfo, type Socket } from "node:net";
import { isPublicAddress } from "./target";

/**
 * A SOCKS5 proxy on this machine that only connects to public addresses.
 *
 * The capture browser opens pages chosen by other people's sites, and it runs on
 * our server or on the admin's computer. Sending every connection through here
 * means a page cannot reach the local network: not by its own address, not through
 * a name that resolves to one, not by a redirect, a pop-up or a WebSocket. Names
 * are resolved here, and the connection goes to the very address that was checked.
 */

const VERSION = 5;
const NO_AUTHENTICATION = 0;
const CONNECT = 1;
const ADDRESS = { ipv4: 1, name: 3, ipv6: 4 } as const;
const REPLY = { ok: 0, refused: 2, unreachable: 4, unsupported: 7 } as const;

export type Resolve = (host: string) => Promise<string[]>;
/** How names are resolved and which addresses may be reached. Only tests change these. */
export type Rules = { resolve: Resolve; allow: (address: string) => boolean };
export type ConnectRequest = { command: number; host: string; port: number };

const resolveAll: Resolve = async (host) => (await lookup(host, { all: true })).map(({ address }) => address);

const PUBLIC_ONLY: Rules = { resolve: resolveAll, allow: isPublicAddress };

/** The address to connect to, or null if the host has any address that is not public or cannot be resolved. */
export async function publicAddressOf(host: string, { resolve, allow }: Rules = PUBLIC_ONLY): Promise<string | null> {
  // A name that does not resolve is refused like any other; the browser then reports the page as unreachable.
  const addresses = isIP(host) ? [host] : await resolve(host).catch(() => []);
  const [first] = addresses;
  return first !== undefined && addresses.every(allow) ? first : null;
}

/** Length of the client's greeting, or null while it has not fully arrived. */
export function greetingLength(data: Buffer): number | null {
  const methods = data[1];
  if (methods === undefined) return null;
  return data.length >= 2 + methods ? 2 + methods : null;
}

const hostLength = (type: number | undefined, data: Buffer): number => {
  if (type === ADDRESS.ipv4) return 4;
  if (type === ADDRESS.ipv6) return 16;
  if (type === ADDRESS.name) return 1 + (data[4] ?? 0);
  throw new Error(`Unknown SOCKS address type ${type}`);
};

const formatIpv6 = (raw: Buffer) => Array.from({ length: 8 }, (_, i) => raw.readUInt16BE(i * 2).toString(16)).join(":");

/** Reads "connect me to host:port". Null while the request has not fully arrived. */
export function parseRequest(data: Buffer): ConnectRequest | null {
  if (data.length < 5) return null;
  const type = data[3];
  const end = 4 + hostLength(type, data);
  if (data.length < end + 2) return null;
  const raw = data.subarray(4, end);
  const host = type === ADDRESS.ipv4 ? raw.join(".") : type === ADDRESS.ipv6 ? formatIpv6(raw) : raw.subarray(1).toString("latin1");
  return { command: data[1] ?? 0, host, port: data.readUInt16BE(end) };
}

const reply = (code: number) => Buffer.from([VERSION, code, 0, ADDRESS.ipv4, 0, 0, 0, 0, 0, 0]);

/** Collects what the client sends until `parse` can read it. The client waits for our answer before sending more. */
function receive<T>(client: Socket, parse: (data: Buffer) => T | null): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stop = () => {
      client.off("data", onData);
      client.off("close", onClose);
      client.pause();
    };
    const onClose = () => {
      stop();
      reject(new Error("The client left during the handshake"));
    };
    const onData = (chunk: Buffer) => {
      chunks.push(chunk);
      try {
        const parsed = parse(Buffer.concat(chunks));
        if (parsed === null) return;
        stop();
        resolve(parsed);
      } catch (error) {
        stop();
        reject(error);
      }
    };
    client.on("data", onData);
    client.on("close", onClose);
    client.resume();
  });
}

async function serve(client: Socket, rules: Rules): Promise<void> {
  await receive(client, greetingLength);
  client.write(Buffer.from([VERSION, NO_AUTHENTICATION]));
  const request = await receive(client, parseRequest);
  if (request.command !== CONNECT) return void client.end(reply(REPLY.unsupported));
  const address = await publicAddressOf(request.host, rules);
  if (!address) return void client.end(reply(REPLY.refused));

  const upstream = connect({ host: address, port: request.port });
  upstream.once("connect", () => {
    client.write(reply(REPLY.ok));
    client.pipe(upstream);
    upstream.pipe(client);
  });
  // Whichever side fails or leaves, the other has nothing left to do.
  upstream.on("error", () => client.end(reply(REPLY.unreachable)));
  upstream.once("close", () => client.destroy());
  client.once("close", () => upstream.destroy());
}

export type GuardProxy = { server: string; close: () => Promise<void> };

export async function startGuardProxy(rules: Rules = PUBLIC_ONLY): Promise<GuardProxy> {
  const clients = new Set<Socket>();
  const proxy = createServer((client) => {
    clients.add(client);
    // Browsers reset connections all the time; without a listener that would end the whole process.
    client.on("error", () => client.destroy());
    client.once("close", () => clients.delete(client));
    // A broken handshake only concerns that one connection.
    serve(client, rules).catch(() => client.destroy());
  });
  await new Promise<void>((ready, fail) => {
    proxy.once("error", fail);
    proxy.listen(0, "127.0.0.1", ready);
  });
  const { port } = proxy.address() as AddressInfo;
  const close = () =>
    new Promise<void>((done) => {
      clients.forEach((client) => client.destroy());
      proxy.close(() => done());
    });
  return { server: `socks5://127.0.0.1:${port}`, close };
}

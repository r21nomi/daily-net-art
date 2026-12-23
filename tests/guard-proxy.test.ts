import { connect, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { greetingLength, parseRequest, publicAddressOf, startGuardProxy, type GuardProxy, type Rules } from "@/lib/thumbnail/guard-proxy";
import { isPublicAddress } from "@/lib/thumbnail/target";

const GREETING = Buffer.from([5, 1, 0]);
const REFUSED = 2;
const UNSUPPORTED = 7;

const toName = (host: string, port: number, command = 1) =>
  Buffer.concat([Buffer.from([5, command, 0, 3, host.length]), Buffer.from(host), Buffer.from([port >> 8, port & 0xff])]);
const toIpv4 = (host: string, port: number) =>
  Buffer.from([5, 1, 0, 1, ...host.split(".").map(Number), port >> 8, port & 0xff]);

describe("socks messages", () => {
  it("waits for the whole greeting", () => {
    expect(greetingLength(Buffer.from([5]))).toBeNull();
    expect(greetingLength(Buffer.from([5, 2, 0]))).toBeNull();
    expect(greetingLength(Buffer.from([5, 2, 0, 1]))).toBe(4);
  });

  it("reads names, IPv4 and IPv6 targets, and waits for the whole request", () => {
    expect(parseRequest(toName("example.com", 443))).toEqual({ command: 1, host: "example.com", port: 443 });
    expect(parseRequest(toIpv4("10.0.0.7", 8080))).toEqual({ command: 1, host: "10.0.0.7", port: 8080 });
    const ipv6 = Buffer.from([5, 1, 0, 4, ...new Array<number>(15).fill(0), 1, 0, 80]);
    expect(parseRequest(ipv6)).toEqual({ command: 1, host: "0:0:0:0:0:0:0:1", port: 80 });
    expect(parseRequest(toName("example.com", 443).subarray(0, 9))).toBeNull();
    expect(parseRequest(Buffer.from([5, 1, 0]))).toBeNull();
    expect(() => parseRequest(Buffer.from([5, 1, 0, 9, 0, 0, 0]))).toThrow();
  });
});

describe("where a host leads", () => {
  const to = (...addresses: string[]): Rules => ({ resolve: async () => addresses, allow: isPublicAddress });

  it("gives the checked address of a public host", async () => {
    expect(await publicAddressOf("example.com", to("93.184.215.14", "2606:2800:21f:cb07:6820:80da:af6b:8b2c"))).toBe("93.184.215.14");
    expect(await publicAddressOf("8.8.8.8", to("127.0.0.1"))).toBe("8.8.8.8");
  });

  it("refuses a name with any private address, an unknown name and a private address", async () => {
    expect(await publicAddressOf("rebind.example", to("93.184.215.14", "127.0.0.1"))).toBeNull();
    expect(await publicAddressOf("127.0.0.1.nip.io", to("127.0.0.1"))).toBeNull();
    expect(await publicAddressOf("nowhere.example", to())).toBeNull();
    const failing: Rules = { resolve: async () => { throw new Error("ENOTFOUND"); }, allow: isPublicAddress };
    expect(await publicAddressOf("gone.example", failing)).toBeNull();
    expect(await publicAddressOf("0:0:0:0:0:0:0:1")).toBeNull();
    expect(await publicAddressOf("192.168.0.1")).toBeNull();
  });
});

describe("guard proxy", () => {
  let proxy: GuardProxy | undefined;
  let target: Server | undefined;
  const sockets: Socket[] = [];

  afterEach(async () => {
    sockets.splice(0).forEach((socket) => socket.destroy());
    await proxy?.close();
    await new Promise((done) => (target ? target.close(done) : done(null)));
    proxy = undefined;
    target = undefined;
  });

  /** Performs the handshake and returns everything the proxy answered after the greeting. */
  async function ask(request: Buffer, rules?: Rules): Promise<Buffer> {
    proxy = await startGuardProxy(rules);
    const socket = connect(Number(new URL(proxy.server).port), "127.0.0.1");
    sockets.push(socket);
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      if (chunks.length === 1) socket.write(request);
    });
    socket.write(GREETING);
    await new Promise((done) => socket.once("close", done));
    return Buffer.concat(chunks).subarray(2);
  }

  /** A local service that must never hear from the proxy. */
  async function listenLocally(): Promise<{ port: number; contacted: () => boolean }> {
    let contacted = false;
    target = createServer((socket) => {
      contacted = true;
      socket.end("secret");
    });
    await new Promise<void>((ready) => target?.listen(0, "127.0.0.1", ready));
    return { port: (target.address() as AddressInfo).port, contacted: () => contacted };
  }

  it("listens on this machine only", async () => {
    proxy = await startGuardProxy();
    expect(proxy.server).toMatch(/^socks5:\/\/127\.0\.0\.1:\d+$/);
  });

  it("refuses a local address without contacting it", async () => {
    const local = await listenLocally();
    const answer = await ask(toIpv4("127.0.0.1", local.port));
    expect(answer[1]).toBe(REFUSED);
    expect(answer.toString()).not.toContain("secret");
    expect(local.contacted()).toBe(false);
  });

  it("refuses a public-looking name that resolves to a local address", async () => {
    const local = await listenLocally();
    const answer = await ask(toName("innocent.example", local.port), { resolve: async () => ["127.0.0.1"], allow: isPublicAddress });
    expect(answer[1]).toBe(REFUSED);
    expect(local.contacted()).toBe(false);
  });

  it("passes data both ways once the address is allowed, and reports a dead one", async () => {
    const anywhere: Rules = { resolve: async () => ["127.0.0.1"], allow: () => true };
    const local = await listenLocally();
    const answer = await ask(toName("allowed.example", local.port), anywhere);
    expect(answer[1]).toBe(0);
    expect(answer.subarray(10).toString()).toBe("secret");
    expect(local.contacted()).toBe(true);

    await proxy?.close();
    await new Promise((done) => target?.close(done));
    expect((await ask(toIpv4("127.0.0.1", local.port), anywhere))[1]).toBe(4);
  });

  it("survives a client that resets its connection", async () => {
    proxy = await startGuardProxy();
    const port = Number(new URL(proxy.server).port);
    const rude = connect(port, "127.0.0.1");
    rude.on("error", () => undefined);
    await new Promise((done) => rude.once("connect", done));
    rude.write(GREETING);
    await new Promise((done) => rude.once("data", done));
    rude.resetAndDestroy();
    await new Promise((done) => setTimeout(done, 50));
    const polite = connect(port, "127.0.0.1");
    sockets.push(polite);
    polite.write(GREETING);
    const [answer] = await new Promise<Buffer[]>((done) => polite.once("data", (chunk: Buffer) => done([chunk])));
    expect(Array.from(answer ?? [])).toEqual([5, 0]);
  });

  it("only connects, and drops a client that does not speak the protocol", async () => {
    expect((await ask(toName("example.com", 80, 2)))[1]).toBe(UNSUPPORTED);
    await proxy?.close();
    expect((await ask(Buffer.from([5, 1, 0, 9, 0, 0, 0]))).length).toBe(0);
  });
});

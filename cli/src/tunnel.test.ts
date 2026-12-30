import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { calculatePKCECodeChallenge } from "oauth4webapi";
import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { authorize, origin } from "./tunnel-auth.js";
import { getPreview, maxBytes, previewOptions } from "./tunnel-preview.js";
import { runTunnel } from "./tunnel.js";

const browser = globalThis.fetch;
const repository = "Demo/Example";
const tunnelId = randomUUID();
const requestId = randomUUID();
const github = {
  actor: "developer",
  actor_id: 9,
  repository_id: 11,
  owner_id: 12,
  full_name: repository,
  default_branch: "main",
  visibility: "private",
  workflow_sha: "a".repeat(40),
};
const token = "test-access-token";

afterEach(() => vi.unstubAllGlobals());

async function localServer(listener: RequestListener) {
  const server = createServer(listener);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as AddressInfo).port;
  return {
    server,
    port,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

function mockApp(grant: object = {}, reader = "voiceover") {
  const scope = `${reader}:tunnel`;
  let redirect: string;
  let verifier: string;
  const calls = vi.fn(async (url: string, options: RequestInit) => {
    const headers = new Headers(options.headers);
    expect(options.method).toBe("POST");
    if (url === origin + "/oauth/register") {
      const data = JSON.parse(String(options.body));
      expect(data).toMatchObject({
        scope,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
      });
      redirect = data.redirect_uris[0];
      expect(redirect).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);
      return Response.json({ ...data, client_id: "public" }, { status: 201 });
    }
    if (url === origin + "/oauth/token") {
      const params = new URLSearchParams(String(options.body));
      expect(Object.fromEntries(params)).toMatchObject({
        client_id: "public",
        code: "test-code",
        redirect_uri: redirect,
        grant_type: "authorization_code",
      });
      expect(headers.has("authorization")).toBe(false);
      expect(params.has("client_secret")).toBe(false);
      verifier = params.get("code_verifier")!;
      return Response.json({
        token_type: "Bearer",
        scope,
        access_token: token,
        expires_in: 900,
        ...grant,
      });
    }
    if (url === origin + `/api/v1/${reader}_tunnels/${tunnelId}/dispatch_run`) {
      expect(headers.get("authorization")).toBe("Bearer " + token);
      const payload = JSON.parse(String(options.body));
      if (!payload.run_id) return Response.json({ action: "dispatch", request_id: requestId });
      expect(payload).toEqual({ request_id: requestId, run_id: 99 });
      return Response.json({ action: "queued" });
    }
    expect(url).toBe(origin + `/api/v1/${reader}_tunnels`);
    expect(headers.get("authorization")).toBe("Bearer " + token);
    expect(JSON.parse(String(options.body))).toEqual({ github, path: "/demo" });
    return Response.json(
      { id: tunnelId, expires_at: Math.floor(Date.now() / 1000) + 900 },
      { status: 201 },
    );
  });
  vi.stubGlobal("fetch", calls);
  return { calls, challenge: () => calculatePKCECodeChallenge(verifier) };
}

async function signIn(messages: string[], reader = "voiceover") {
  const scope = `${reader}:tunnel`;
  await vi.waitFor(() => expect(messages[0]).toContain("/start"));
  const link = messages[0].match(/http:\/\/127\.0\.0\.1:\d+\/start/)![0];
  const started = await browser(link, { redirect: "manual" });
  const url = new URL(started.headers.get("location")!);
  expect(url.origin + url.pathname).toBe(origin + "/oauth/authorize");
  const params = url.searchParams;
  expect(Object.fromEntries(params)).toMatchObject({
    scope,
    response_type: "code",
    code_challenge_method: "S256",
  });
  const callback = new URL(params.get("redirect_uri")!);
  expect(callback.origin).toBe(new URL(link).origin);
  callback.searchParams.set("code", "test-code");
  callback.searchParams.set("state", "wrong");
  expect((await browser(callback)).status).toBe(400);
  callback.searchParams.set("state", params.get("state")!);
  expect((await browser(callback)).status).toBe(200);
  return params;
}

describe("preview policy", () => {
  it("permits app routes and Vite modules but rejects unsafe targets", () => {
    const check = (path: string) => previewOptions("5173", repository, path);
    for (const path of [
      "/",
      "/demo-v1/a_b.html/",
      "/@vite/client",
      "/@id/app",
      "/node_modules/.vite/deps/react.js?v=42",
      "/api?q=/foo%2F%25",
      "/source%20name.tsx",
      "/" + "a".repeat(2047),
    ]) {
      expect(check(path)).toEqual({ port: 5173, repository, path });
    }
    for (const path of [
      "",
      "demo",
      "//other",
      "http://test",
      "/../x",
      "/.env",
      "/a/.git",
      "/demo#one",
      "/x/%2e%2e",
      "/é",
      "/a\\b",
      "/foo\n",
      "/x?y=%0a",
      "/x?y=%0d",
      "/?a=%",
      "/%zz",
      "/foo%2fbar",
      "/%25",
      "/x%5c",
      "/@fs/src",
      "/%40fs/src",
      "/%2evite/test",
      "/a b",
      "/" + "a".repeat(2048),
    ]) {
      expect(() => check(path)).toThrow();
    }
    for (const port of ["", "0", "-1", "65536", "5173x"])
      expect(() => previewOptions(port, repository, "/")).toThrow();
    expect(() => previewOptions("5173", "Demo/..", "/")).toThrow();
  });

  it("uses only fixed Accept values and limits types, bytes and redirects", async () => {
    const paths: string[] = [];
    const site = await localServer((req, res) => {
      paths.push(req.url!);
      if (req.url === "/go") return res.writeHead(302, { Location: "/secret" }).end();
      if (req.url === "/missing") return res.writeHead(404).end("private error");
      if (req.url === "/large")
        return res.writeHead(200, { "Content-Type": "text/css" }).end(Buffer.alloc(maxBytes + 1));
      if (req.url === "/demo")
        return res.writeHead(200, { "Content-Type": "application/json" }).end();
      if (req.url === "/private")
        return res.writeHead(200, { "Content-Type": "text/plain" }).end("private");
      res
        .writeHead(200, {
          "Content-Type":
            req.headers.accept === "*/*" ? "text/javascript; charset=utf-8" : req.headers.accept!,
        })
        .end(req.headers.accept);
    });
    const preview = previewOptions(String(site.port), repository, "/demo");
    const read = (path: string, hint?: string, remaining = maxBytes * 2) =>
      getPreview(preview, path, new AbortController().signal, { remaining }, hint);
    try {
      for (const path of ["/@fs/x", "/assets/../secret", "/assets/%2e", "/assets/.env", "//other"])
        expect(await read(path)).toEqual({ status: 404 });
      expect(await read("/home", "text/html")).toEqual({ status: 404 });
      expect(paths).toEqual([]);
      for (const path of ["/demo", "/go", "/private", "/large"])
        expect(await read(path)).toEqual({ status: 502 });
      expect(paths).not.toContain("/secret");
      expect(await read("/missing")).toEqual({ status: 404 });
      expect(await read("/x.css", undefined, 2)).toEqual({ status: 502 });
      for (const [path, value, hint] of [
        ["/x.css", "text/css"],
        ["/x.css", "*/*", "any"],
        ["/x.css?import", "*/*"],
        ["/@vite/client", "*/*"],
        ["/node_modules/.vite/deps/react.js?v=42", "*/*"],
        ["/api/orders?limit=5", "application/json"],
        ["/data", "application/json", "json"],
        ["/theme", "text/css", "css"],
        ["/cart", "text/html", "html"],
      ]) {
        expect(await read(path, hint)).toEqual({
          status: 200,
          type: value === "*/*" ? "text/javascript" : value,
          body: Buffer.from(value).toString("base64"),
        });
        expect(paths.at(-1)).toBe(path);
      }
    } finally {
      site.close();
    }
  });
});

describe("screen reader tunnel", () => {
  it("stops listening and does not exchange credentials after cancellation", async () => {
    const app = mockApp();
    const messages: string[] = [];
    const controller = new AbortController();
    const result = expect(
      authorize(controller.signal, (link) => messages.push(link)),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(messages[0]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/start$/));
    controller.abort();
    await result;
    await expect(browser(messages[0], { redirect: "manual" })).rejects.toThrow();
    expect(app.calls).toHaveBeenCalledTimes(1);
  });

  it.each([
    { scope: "voiceover:run" },
    { scope: "nvda:tunnel" },
    { scope: "voiceover:tunnel scan:read" },
    { refresh_token: "test-refresh" },
    { expires_in: 901 },
  ])("rejects an overprivileged token without creating a tunnel", async (grant) => {
    const app = mockApp(grant);
    const messages: string[] = [];
    const result = expect(
      authorize(new AbortController().signal, (link) => messages.push(link)),
    ).rejects.toThrow(/grant/);
    await signIn(messages);
    await result;
    expect(app.calls).toHaveBeenCalledTimes(2);
  });
  it.each([
    ["voiceover", "close"],
    ["nvda", "close"],
    ["nvda", "interrupt"],
  ] as const)(
    "keeps a %s tunnel active until %s and relays only an approved GET",
    async (reader, stop) => {
      const app = mockApp({}, reader);
      const controller = new AbortController();
      const requests: string[] = [];
      const site = await localServer((req, res) => {
        requests.push(req.method + " " + req.url);
        expect(req.headers.authorization).toBeUndefined();
        expect(req.headers.cookie).toBeUndefined();
        expect(req.headers.host).toBe("127.0.0.1:" + site.port);
        res
          .writeHead(200, {
            "Content-Type": "Text/HTML; charset=utf-8",
            "Set-Cookie": "cookie=value",
          })
          .end("demo");
      });
      const ws = new WebSocketServer({ server: site.server });
      const connection = once(ws, "connection");
      const messages: string[] = [];
      const preview = previewOptions(String(site.port), repository, "/demo");
      const dispatch = vi.fn(async () => 99);
      const cancel = vi.fn(async () => {});
      const task = runTunnel(
        reader === "voiceover" ? preview : { ...preview, reader },
        controller.signal,
        (message) => messages.push(message),
        { github, dispatch, cancel, completed: async () => false },
        (url, protocol, options) => {
          expect(url).toBe("wss://app.accesslint.com/cable");
          return new WebSocket(`ws://127.0.0.1:${site.port}/cable`, protocol, options);
        },
      );
      const settled = vi.fn();
      void task.then(settled, settled);
      try {
        const params = await signIn(messages, reader);
        const [peer, request] = await connection;
        expect(request.headers.origin).toBe(origin);
        expect(request.headers.authorization).toBe("Bearer " + token);
        expect(await app.challenge()).toBe(params.get("code_challenge"));
        const send = (frame: object) => peer.send(JSON.stringify(frame));
        const receive = async () => JSON.parse((await once(peer, "message"))[0].toString());
        send({ type: "welcome" });
        const { command, identifier } = await receive();
        expect(command).toBe("subscribe");
        expect(JSON.parse(identifier)).toEqual({
          channel: "VoiceoverTunnelChannel",
          role: "developer",
          id: tunnelId,
        });
        expect(messages).toHaveLength(1);
        expect(dispatch).not.toHaveBeenCalled();
        send({ type: "confirm_subscription", identifier });
        const request_id = randomUUID();
        send({ identifier, message: { request_id, path: "/demo", accept: "html" } });
        const reply = await receive();
        expect(reply).toMatchObject({ command: "message", identifier });
        expect(JSON.parse(reply.data)).toEqual({
          action: "relay",
          request_id,
          status: 200,
          type: "text/html",
          body: "ZGVtbw==",
        });
        send({ identifier, message: { request_id, path: "/demo" } });
        send({ identifier, message: { request_id: randomUUID(), path: "/.secret" } });
        expect(JSON.parse((await receive()).data)).toMatchObject({ status: 404 });
        expect(requests).toEqual(["GET /demo"]);
        expect(settled).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();
        expect(messages.join(" ")).toContain("Ctrl+C");
        const disconnected = once(peer, "close");
        if (stop === "interrupt") {
          controller.abort();
          await expect(task).rejects.toThrow("Tunnel disconnected");
        } else {
          send({ identifier, message: { closed: true } });
          await task;
        }
        await disconnected;
        expect(dispatch).toHaveBeenCalledExactlyOnceWith(requestId, expect.any(AbortSignal));
        expect(cancel).toHaveBeenCalledExactlyOnceWith(99);
        expect(app.calls).toHaveBeenCalledTimes(5);
        expect(messages.join(" ")).toContain("accesslint://tunnel/" + tunnelId);
        const name = reader === "voiceover" ? "VoiceOver" : "NVDA";
        expect(messages.join(" ")).toContain(`${name} tunnel ready`);
        for (const secret of [token, "test-code", "test-refresh", params.get("state")!])
          expect(messages.join(" ")).not.toContain(secret);
      } finally {
        controller.abort();
        ws.close();
        site.close();
      }
    },
  );
});

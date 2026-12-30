import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as oauth from "oauth4webapi";

export const origin = "https://app.accesslint.com";
export const readerNames = { voiceover: "VoiceOver", nvda: "NVDA" };
export type Reader = keyof typeof readerNames;
const issuer = { issuer: origin, token_endpoint: origin + "/oauth/token" };

export async function postJson(path: string, body: object, signal: AbortSignal, token?: string) {
  const response = await fetch(origin + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    redirect: "error",
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw new Error("Request refused");
  return response.json();
}

export async function authorize(
  signal: AbortSignal,
  prompt: (link: string) => void,
  reader: Reader = "voiceover",
) {
  const scope = `${reader}:tunnel`;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 5000 });
  server.maxConnections = 8;
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
    const local = `http://${host}`;
    const redirect = local + "/callback";
    const registration = await postJson(
      "/oauth/register",
      {
        client_name: `AccessLint CLI ${readerNames[reader]} preview`,
        redirect_uris: [redirect],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope,
      },
      deadline,
    );
    if (
      registration.scope !== scope ||
      registration.token_endpoint_auth_method !== "none" ||
      registration.client_secret !== undefined ||
      !Array.isArray(registration.grant_types) ||
      registration.grant_types.length !== 1 ||
      registration.grant_types[0] !== "authorization_code" ||
      !registration.client_id ||
      typeof registration.client_id !== "string"
    ) {
      throw new Error("Unexpected OAuth registration");
    }
    const client = { client_id: registration.client_id };
    const verifier = oauth.generateRandomCodeVerifier();
    const state = oauth.generateRandomState();
    const request = new URL("/oauth/authorize", origin);
    request.search = new URLSearchParams({
      client_id: client.client_id,
      redirect_uri: redirect,
      response_type: "code",
      scope,
      state,
      code_challenge_method: "S256",
      code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    }).toString();
    const params = await new Promise<URLSearchParams>((resolve, reject) => {
      deadline.throwIfAborted();
      deadline.addEventListener("abort", () => reject(deadline.reason), { once: true });
      let started = false;
      let finished = false;
      server.on("request", (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Content-Type", "text/plain");
        if (req.method !== "GET" || req.headers.host !== host || finished) {
          res.writeHead(404).end();
          return;
        }
        if (!started && req.url === "/start") {
          started = true;
          res.writeHead(302, { Location: request.href }).end();
          return;
        }
        if (!started || !req.url?.startsWith("/callback?")) {
          res.writeHead(404).end();
          return;
        }
        const callback = new URL(req.url, local);
        if (
          callback.searchParams.get("state") !== state ||
          callback.searchParams.getAll("state").length !== 1
        ) {
          res.writeHead(400).end("Invalid login attempt.");
          return;
        }
        finished = true;
        try {
          const validated = oauth.validateAuthResponse(issuer, client, callback, state);
          res.end("Return to AccessLint in your terminal.");
          resolve(validated);
        } catch {
          res.writeHead(400).end("AccessLint authorization failed.");
          reject(new Error("Authorization failed"));
        }
      });
      prompt(local + "/start");
    });
    const response = await oauth.authorizationCodeGrantRequest(
      issuer,
      client,
      oauth.None(),
      params,
      redirect,
      verifier,
      { signal: AbortSignal.any([deadline, AbortSignal.timeout(15000)]) },
    );
    const token = await oauth.processAuthorizationCodeResponse(issuer, client, response);
    if (
      token.scope !== scope ||
      token.token_type !== "bearer" ||
      token.refresh_token !== undefined ||
      !Number.isSafeInteger(token.expires_in) ||
      !token.expires_in ||
      token.expires_in < 1 ||
      token.expires_in > 900
    ) {
      throw new Error("Unexpected grant");
    }
    return { token: token.access_token, expiresAt: Date.now() + token.expires_in * 1000 };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

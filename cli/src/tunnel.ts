import { constants } from "node:os";
import { createInterface } from "node:readline/promises";
import { defineCommand } from "citty";
import { loadConfig, selectTarget } from "./config.js";
import { deprecated, outputArgs, readerArg, readerEnvironments, repoArg } from "./options.js";
import WebSocket from "ws";
import { Interrupted, withInterrupt } from "./interrupt.js";
import { authorize, origin, postJson, readerNames, type Reader } from "./tunnel-auth.js";
import { getPreview, localPreview, type Preview } from "./tunnel-preview.js";
import {
  checkGithubLogin,
  currentRepository,
  GitHubError,
  prepareGithub,
  uuid,
  validRepository,
  waitForDispatch,
} from "./github-dispatch.js";

type Target = (Preview | { repository: string; url: string }) & { reader?: Reader };

function connect(address: string, protocol: string, options: WebSocket.ClientOptions) {
  return new WebSocket(address, protocol, options);
}

export async function runTunnel(
  preview: Target,
  signal: AbortSignal,
  output: (text: string) => void,
  workflow: Awaited<ReturnType<typeof prepareGithub>>,
  socketFor = connect,
  onReady?: (target: string) => void,
) {
  const { reader = "voiceover" } = preview;
  if ("url" in preview && reader !== "voiceover") throw new Error("NVDA requires a local preview.");
  const name = readerNames[reader];
  const { token, expiresAt } = await authorize(
    signal,
    (link) =>
      output(`Open ${link} on this computer within three minutes to authorize the ${name} tunnel.`),
    reader,
  );
  const { id, expires_at } = await postJson(
    `/api/v1/${reader}_tunnels`,
    {
      github: workflow.github,
      ...("url" in preview ? { url: preview.url } : { path: preview.path }),
    },
    signal,
    token,
  );
  const lifetime = Math.min(expiresAt, expires_at * 1000) - Date.now();
  if (
    typeof id !== "string" ||
    !uuid.test(id) ||
    !Number.isSafeInteger(expires_at) ||
    lifetime <= 0
  )
    throw new Error("Invalid tunnel response");
  const identifier = JSON.stringify({ channel: "VoiceoverTunnelChannel", role: "developer", id });
  signal.throwIfAborted();
  const ws = socketFor("wss://app.accesslint.com/cable", "actioncable-v1-json", {
    origin,
    headers: { Authorization: `Bearer ${token}` },
    handshakeTimeout: 10000,
    followRedirects: false,
    perMessageDeflate: false,
    maxPayload: 8192,
  });
  const controller = new AbortController();
  const budget = { remaining: 32 * 1024 * 1024 };
  const requests = new Set<string>();
  let active = 0;
  let subscribed = false;
  let confirmed = false;
  let dispatch: Promise<void> | undefined;
  let dispatchError: unknown;
  try {
    await new Promise<void>((resolve, reject) => {
      const failed = () => finish(false);
      const timeout = setTimeout(failed, 15000);
      const expiry = setTimeout(() => finish(confirmed), lifetime);
      function finish(ok: boolean) {
        if (controller.signal.aborted) return;
        clearTimeout(timeout);
        clearTimeout(expiry);
        signal.removeEventListener("abort", failed);
        controller.abort();
        ws.terminate();
        if (ok) resolve();
        else reject(dispatchError ?? new Error("Tunnel disconnected"));
      }
      function send(message: object) {
        if (controller.signal.aborted) return;
        if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 12 * 1024 * 1024)
          return failed();
        ws.send(JSON.stringify(message), (error) => {
          if (error) failed();
        });
      }
      function relay(request_id: string, reply: object) {
        send({
          command: "message",
          identifier,
          data: JSON.stringify({ action: "relay", request_id, ...reply }),
        });
      }
      ws.on("error", failed);
      ws.once("close", failed);
      signal.addEventListener("abort", failed, { once: true });
      ws.on("message", (raw, binary) => {
        try {
          if (binary) return failed();
          const frame = JSON.parse(raw.toString());
          if (frame.type === "disconnect") return failed();
          if (frame.type === "welcome" && !subscribed) {
            subscribed = true;
            return send({ command: "subscribe", identifier });
          }
          if (frame.type === "ping") {
            if (confirmed) timeout.refresh();
            return;
          }
          if (!subscribed || frame.identifier !== identifier) return;
          if (frame.type === "reject_subscription") return failed();
          if (frame.type === "confirm_subscription" && !confirmed) {
            confirmed = true;
            timeout.refresh();
            const target = "url" in preview ? preview.url : "accesslint://tunnel/" + id;
            onReady?.(target);
            output(`${name} tunnel ready for ${workflow.github.full_name}: ${target}`);
            output(
              "Confirm one launch in your assistant. Keep this terminal open. Ctrl+C stops sharing.",
            );
            dispatch = waitForDispatch(
              workflow,
              `/api/v1/${reader}_tunnels/${id}/dispatch_run`,
              token,
              controller.signal,
              output,
            ).catch((error) => {
              dispatchError = error;
              failed();
            });
            return;
          }
          if (!confirmed || !frame.message) return;
          if (frame.message.closed === true) return finish(true);
          if ("url" in preview) return failed();
          const { request_id, path } = frame.message;
          if (typeof request_id !== "string" || !uuid.test(request_id) || requests.has(request_id))
            return;
          if (requests.size >= 512 || budget.remaining <= 0) return failed();
          requests.add(request_id);
          if (
            Object.keys(frame.message).some(
              (key) => !["request_id", "path", "accept"].includes(key),
            )
          )
            return relay(request_id, { status: 404 });
          if (active >= 4) return relay(request_id, { status: 502 });
          active++;
          getPreview(preview, path, controller.signal, budget, frame.message.accept)
            .then((reply) => relay(request_id, reply))
            .catch(failed)
            .finally(() => active--);
        } catch {
          failed();
        }
      });
    });
  } finally {
    await dispatch;
  }
}

async function confirmSharing(signal: AbortSignal, interrupt: (name: NodeJS.Signals) => void) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    console.error(
      "Confirm in a terminal or use --allow-all-get-routes only after approval for this app and repository.",
    );
    return false;
  }
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  const cancel = () => interrupt("SIGINT");
  terminal.once("close", cancel);
  try {
    const answer = await terminal.question("Share all GET routes? Type yes to continue: ", {
      signal,
    });
    return answer.trim() === "yes";
  } finally {
    terminal.off("close", cancel);
    terminal.close();
  }
}

export function labTarget(source: string, reader: Reader, share: boolean) {
  const local = /^http:\/\/(?:localhost|127\.0\.0\.1):([1-9]\d{0,4})(\/.*)?$/.exec(source);
  if (local) return localPreview(local[1], local[2] ?? "/");
  if (
    reader === "voiceover" &&
    !share &&
    /^https:\/\/[a-z0-9.-]+(?:\/[a-zA-Z0-9_./~-]*)?$/.test(source)
  )
    return { url: source };
  throw new Error(
    "Provide a local HTTP target with a port, or an approved public HTTPS page for VoiceOver.",
  );
}

export const tunnelCommand = defineCommand({
  meta: {
    name: "connect",
    description:
      "Run a screen reader tunnel in the foreground. Requires GitHub CLI (gh). Ctrl+C to stop. Use lab init to create the workflow.",
  },
  args: {
    source: {
      type: "positional",
      required: false,
      description: "Local target, http://localhost:PORT/path or approved VoiceOver HTTPS page",
    },
    reader: readerArg,
    repo: repoArg,
    ...outputArgs,
    port: { type: "string", description: "Deprecated. Pass http://localhost:PORT/path" },
    path: { type: "string", description: "Deprecated. Include the path in the URL" },
    url: { type: "string", description: "Deprecated. Pass the URL as the target" },
    "allow-all-get-routes": {
      type: "boolean",
      description:
        "Explicitly approve sharing all GET routes, including source and data, without prompting",
    },
  },
  async run({ args }) {
    const reader = args.reader;
    if (reader !== "nvda" && reader !== "voiceover") {
      console.error("Choose --reader voiceover or --reader nvda.");
      process.exitCode = 2;
      return;
    }
    const name = readerNames[reader];
    const repo = args.repo;
    let target;
    try {
      if (repo !== undefined && !validRepository(repo))
        throw new Error("Specify one --repo OWNER/REPO.");
      if (
        args._.length > 1 ||
        [args.source, args.port, args.url].filter((v) => v !== undefined).length > 1 ||
        (args.path !== undefined && !args.port && !(args.path === "/" && args.url))
      )
        throw new Error("Choose one target or URL.");
      if (args.port !== undefined) {
        deprecated("--port and --path", "lab connect http://localhost:PORT/path");
        target = localPreview(args.port, args.path ?? "/");
      } else {
        if (args.url !== undefined) deprecated("--url", "lab connect HTTPS_PAGE");
        const source =
          args.url ??
          selectTarget(await loadConfig(process.cwd()), args.source)?.url ??
          args.source;
        if (typeof source !== "string" || !source)
          throw new Error("Provide a target name or URL, or set a default with accesslint init.");
        if (args.url !== undefined && !source.startsWith("https://"))
          throw new Error("Use a public HTTPS URL with --url.");
        target = labTarget(source, reader, args["allow-all-get-routes"]);
      }
    } catch (error) {
      console.error((error as Error).message);
      process.exitCode = 2;
      return;
    }
    try {
      await withInterrupt(async (signal, interrupt) => {
        await checkGithubLogin(signal);
        const repository = repo ?? (await currentRepository(signal));
        const preview: Target = { ...target, repository };
        const workflow = await prepareGithub(repository, reader, signal);
        console.error(
          `Your GitHub CLI will start one confirmed run of ${readerEnvironments[reader].label} in ${repository}. Actions minutes may apply.`,
        );
        if ("port" in preview) {
          console.error(
            `AccessLint and the GitHub Actions runner can read ALL GET routes on 127.0.0.1:${preview.port}, including source and data. Only use a dedicated test app with no secrets or private data.`,
          );
          if (args["allow-all-get-routes"] !== true && !(await confirmSharing(signal, interrupt))) {
            console.error("Tunnel cancelled.");
            process.exitCode = 2;
            return;
          }
        }
        console.error(`${name} tunnel runs in the foreground. Press Ctrl+C to stop.`);
        await runTunnel(
          { ...preview, reader },
          signal,
          console.error,
          workflow,
          connect,
          (reference) => {
            if (args.format === "json")
              console.log(
                JSON.stringify(
                  { reader, repository, ready: true, target: reference },
                  null,
                  args.pretty ? 2 : 0,
                ),
              );
          },
        );
        console.error(`${name} tunnel closed.`);
      });
    } catch (error) {
      if (error instanceof Interrupted) {
        console.error(`${name} tunnel stopped.`);
        process.exitCode = 128 + constants.signals[error.signal];
        return;
      }
      console.error(
        error instanceof GitHubError
          ? error.message
          : `${name} tunnel stopped or unavailable. Check the target, AccessLint workspace, GitHub account and pinned workflow.`,
      );
      process.exitCode = 2;
    }
  },
});

import { get } from "node:http";
import { validRepository } from "./github-dispatch.js";

export type Preview = { port: number; repository: string; path: string };
export const maxBytes = 2 * 1024 * 1024;
const allowedTypes = new Set([
  "text/html",
  "text/css",
  "text/javascript",
  "application/javascript",
  "application/json",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/svg+xml",
  "image/x-icon",
  "font/woff",
  "font/woff2",
]);

type Reply = { status: 404 | 502 } | { status: 200; type: string; body: string };

export function safePath(path: unknown): path is string {
  if (
    typeof path !== "string" ||
    path.length > 2048 ||
    !/^\/(?!\/)[!-~]*$/.test(path) ||
    /[#\\]|%(?![a-f\d]{2})|%0[ad]/i.test(path)
  )
    return false;
  const pathname = path.split("?", 1)[0];
  if (/%(?:2f|5c|25)/i.test(pathname)) return false;
  try {
    return pathname.split("/").every((raw) => {
      const segment = decodeURIComponent(raw);
      return (
        !/\p{Cc}/u.test(segment) &&
        (!segment.startsWith(".") || raw === ".vite") &&
        segment.toLowerCase() !== "@fs"
      );
    });
  } catch {
    return false;
  }
}

export function previewOptions(port: string, repository: string, path: string): Preview {
  if (!validRepository(repository)) throw new Error("Invalid preview options");
  return { ...localPreview(port, path), repository };
}

export function localPreview(port: string, path: string) {
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535 || !safePath(path)) {
    throw new Error("Invalid preview options");
  }
  return { port: Number(port), path };
}

function accept(path: string, entry: boolean, hint: unknown) {
  switch (hint) {
    case "html":
      return "text/html";
    case "css":
      return "text/css";
    case "json":
      return "application/json";
    case "any":
      return "*/*";
    case undefined:
      break;
    default:
      return null;
  }
  if (entry) return "text/html";
  const [pathname, query] = path.split("?", 2);
  const params = new URLSearchParams(query);
  if (params.has("import") || params.has("raw") || params.has("url")) return "*/*";
  if (pathname.endsWith(".json") || /^\/api(?:\/|$)/.test(pathname)) return "application/json";
  if (pathname.endsWith(".css")) return "text/css";
  return "*/*";
}

export async function getPreview(
  preview: Preview,
  path: unknown,
  signal: AbortSignal,
  budget: { remaining: number },
  hint?: unknown,
): Promise<Reply> {
  if (!safePath(path)) return { status: 404 };
  const entry = path === preview.path;
  const requested = accept(path, entry, hint);
  if (!requested) return { status: 404 };
  const limit = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  try {
    const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
      get(
        {
          hostname: "127.0.0.1",
          port: preview.port,
          path,
          agent: false,
          signal: limit,
          headers: { "Accept-Encoding": "identity", Accept: requested },
        },
        resolve,
      ).once("error", reject);
    });
    try {
      if (response.statusCode === 404) return { status: 404 };
      const type = response.headers["content-type"]?.split(";")[0].trim().toLowerCase();
      if (
        response.statusCode !== 200 ||
        !type ||
        !allowedTypes.has(type) ||
        (entry && type !== "text/html") ||
        (response.headers["content-encoding"] ?? "identity") !== "identity" ||
        Number(response.headers["content-length"]) > Math.min(maxBytes, budget.remaining)
      )
        return { status: 502 };
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of response) {
        bytes += chunk.length;
        budget.remaining -= chunk.length;
        if (bytes > maxBytes || budget.remaining < 0) return { status: 502 };
        chunks.push(chunk);
      }
      if (!response.complete) return { status: 502 };
      return { status: 200, type, body: Buffer.concat(chunks).toString("base64") };
    } finally {
      response.destroy();
    }
  } catch {
    return { status: 502 };
  }
}

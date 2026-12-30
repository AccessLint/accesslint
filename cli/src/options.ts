import type { Reader } from "./tunnel-auth.js";

export const readerEnvironments = {
  voiceover: { platform: "macos", browser: "safari", label: "VoiceOver on macOS with Safari" },
  nvda: { platform: "windows", browser: "chrome", label: "NVDA on Windows with Chrome" },
} as const satisfies Record<Reader, { platform: string; browser: string; label: string }>;

export const outputArgs = {
  format: {
    type: "string",
    alias: "f",
    default: "text",
    description: "Output format (text or json)",
  },
  pretty: { type: "boolean", description: "Indent JSON output" },
} as const;

export const readerArg = {
  type: "string",
  default: "voiceover",
  description: "voiceover (macOS with Safari) or nvda (Windows with Chrome)",
} as const;

export const repoArg = {
  type: "string",
  alias: "R",
  description: "GitHub OWNER/REPO (defaults to the current repository)",
} as const;

export const cdpPortArg = {
  type: "string",
  description: "Use a Chrome debugging endpoint on this port",
} as const;

export const cdpArgs = {
  "cdp-port": cdpPortArg,
  host: {
    type: "string",
    description: "Use an existing Chrome debugging host (default port 9222)",
  },
} as const;

export function cdpPort(port?: string) {
  if (port === undefined) return;
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
    throw new Error("--cdp-port must be an integer from 1 to 65535");
  }
  return Number(port);
}

export function printResult(
  args: { format: string; pretty?: boolean },
  result: unknown,
  text: string,
) {
  console.log(args.format === "json" ? JSON.stringify(result, null, args.pretty ? 2 : 0) : text);
}

export function deprecated(old: string, replacement: string) {
  console.error(`Deprecated: ${old}. Use ${replacement}.`);
}

#!/usr/bin/env node
import { defineCommand, runCommand, renderUsage, type ArgsDef, type CommandDef } from "citty";
import { scanCommand, snapshotCommand, version } from "./audit.js";
import { browserCommand, legacyBrowserCommands } from "./browser.js";
import { diffCommand } from "./diff.js";
import { doctorCommand, labDoctorCommand } from "./doctor.js";
import { coreEngineVersion } from "./iife-source.js";
import { initCommand } from "./init.js";
import { deprecated } from "./options.js";
import { tunnelCommand } from "./tunnel.js";
import { tunnelInitCommand } from "./tunnel-workflow.js";

const labCommand = defineCommand({
  meta: { name: "lab", description: "Set up and connect to a screen reader on GitHub Actions" },
  subCommands: { init: tunnelInitCommand, doctor: labDoctorCommand, connect: tunnelCommand },
});

const versionText = `${version} (engine ${coreEngineVersion()})`;
const main = defineCommand({
  meta: {
    name: "accesslint",
    version: versionText,
    description: "Audit accessibility and test with screen readers",
  },
  subCommands: {
    init: initCommand,
    doctor: doctorCommand,
    scan: scanCommand,
    snapshot: snapshotCommand,
    diff: diffCommand,
    lab: labCommand,
    browser: browserCommand,
  },
});

function projectArgs(argv: string[]) {
  const args: string[] = [];
  let cwd;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") return { args: [...args, ...argv.slice(i)], cwd };
    if (arg !== "--cwd" && !arg.startsWith("--cwd=")) {
      args.push(arg);
      continue;
    }
    if (cwd) throw new Error("Specify --cwd once");
    cwd = arg === "--cwd" ? argv[++i] : arg.slice(6);
    if (!cwd || cwd.startsWith("-")) throw new Error("Provide a directory with --cwd");
  }
  return { args, cwd };
}

function aliases(args: string[]) {
  if (args[0] === "tunnel") {
    if (args[1] === "init") {
      deprecated("accesslint tunnel init", "accesslint lab init");
      args[0] = "lab";
    } else {
      deprecated("accesslint tunnel", "accesslint lab connect");
      args.splice(0, 1, "lab", "connect");
    }
  }
  const replacements = new Map<string, string>();
  if (["scan", "diff", "snapshot", "browser"].includes(args[0])) {
    replacements.set("--port", "--cdp-port");
    replacements.set("-p", "--cdp-port");
    replacements.set("--wait-timeout", "--timeout");
  }
  if (args[0] === "lab") replacements.set("--repository", "--repo");
  for (let i = 1; i < args.length && args[i] !== "--"; i++) {
    const [name] = args[i].split("=", 1);
    const replacement = replacements.get(name);
    if (replacement) {
      deprecated(name, replacement);
      args[i] = replacement + args[i].slice(name.length);
    }
  }
}

async function run(argv: string[]) {
  const { args, cwd } = projectArgs(argv);
  if (args.length === 1 && args[0] === "--version") {
    console.log(versionText);
    return;
  }
  aliases(args);
  const path = ["accesslint"];
  let cmd: CommandDef = main;
  while (cmd.subCommands && args.length && !["--help", "-h"].includes(args[0])) {
    const name = args.shift()!;
    const visible =
      typeof cmd.subCommands === "function" ? await cmd.subCommands() : await cmd.subCommands;
    const children: typeof visible =
      cmd === browserCommand ? { ...visible, ...legacyBrowserCommands } : visible;
    if (!Object.hasOwn(children, name))
      throw new Error(`Unknown command. Run ${path.join(" ")} --help.`);
    const child = children[name];
    cmd = typeof child === "function" ? await child() : await child;
    path.push(name);
  }
  const definitions: ArgsDef =
    (typeof cmd.args === "function" ? await cmd.args() : await cmd.args) ?? {};
  if (cmd.subCommands || args.includes("--help") || args.includes("-h")) {
    const visible = Object.fromEntries(
      Object.entries(definitions).filter(([, d]) => !d.description?.startsWith("Deprecated.")),
    );
    const help = await renderUsage<ArgsDef>(
      {
        ...cmd,
        args: {
          ...visible,
          cwd: {
            type: "string",
            description: "Project directory (defaults to the current directory)",
          },
        },
      },
      { meta: { name: path.slice(0, -1).join(" ") } },
    );
    console.log(help.replaceAll("`", "").trimEnd());
    return;
  }
  for (const arg of args) {
    if (arg === "--") break;
    const match = /^--(?:no-)?([^=]+)(?:=(.*))?$/s.exec(arg);
    if (!match) continue;
    const [, name, value] = match;
    const type = definitions[name]?.type;
    if (type === "positional") throw new Error(`Pass ${name} as a positional argument.`);
    if (type === "boolean" && value !== undefined && !["true", "false"].includes(value))
      throw new Error(`Use --${name} without a value, or specify true or false.`);
  }
  if (cwd) process.chdir(cwd);
  await runCommand(
    {
      ...cmd,
      setup({ args: parsed }) {
        const allowed = new Set(["_"]);
        let positionals = 0;
        for (const [name, def] of Object.entries(definitions)) {
          if (def.type === "positional") {
            if (parsed[name] === "") throw new Error(`Provide a nonempty ${name}.`);
            positionals++;
            allowed.add(name);
            continue;
          }
          allowed.add(name);
          if ("alias" in def && def.alias)
            for (const alias of [def.alias].flat()) allowed.add(alias);
          const value = parsed[name];
          if (value !== undefined && (typeof value !== def.type || value === ""))
            throw new Error(`Invalid or repeated --${name} option`);
        }
        if (parsed._.length > positionals) throw new Error("Too many positional arguments");
        for (const key of Object.keys(parsed))
          if (!allowed.has(key))
            throw new Error(`Unknown option --${key}. Run ${path.join(" ")} --help.`);
        if (
          parsed.format &&
          !["text", "json", ...(cmd === scanCommand ? ["sarif"] : [])].includes(
            String(parsed.format),
          )
        )
          throw new Error("Use --format text or json, or sarif for scan");
      },
    },
    { rawArgs: args },
  );
}

run(process.argv.slice(2)).catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 2;
});

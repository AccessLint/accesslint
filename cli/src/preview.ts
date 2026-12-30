import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { connect, createServer, type AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

const host = "127.0.0.1";

async function freePort() {
  const server = createServer();
  server.listen(0, host);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

function listening(port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = connect({ host, port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.setTimeout(500, () => socket.destroy(new Error("Timeout")));
  });
}

function checkServer(child: ChildProcess, signal: AbortSignal) {
  signal.throwIfAborted();
  if (child.exitCode !== null || child.signalCode !== null) {
    throw new Error(`Preview exited early (${child.signalCode ?? child.exitCode})`);
  }
}

async function stopServer(child: ChildProcess) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    if (child.exitCode === null && child.signalCode === null) {
      execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    }
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
    for (let i = 0; i < 10; i++) {
      await sleep(50);
      process.kill(-child.pid, 0);
    }
    process.kill(-child.pid, "SIGKILL");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
}

export async function withPreview<T>(
  source: { cwd: string; revision: string },
  command: string,
  timeoutMs: number,
  signal: AbortSignal,
  previousPort: number | undefined,
  audit: (origin: string) => Promise<T>,
) {
  let port = await freePort();
  while (port === previousPort) port = await freePort();
  signal.throwIfAborted();
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("GIT_")) delete env[key];
  }
  const child = spawn(command, {
    cwd: source.cwd,
    shell: true,
    detached: process.platform !== "win32",
    stdio: ["ignore", 2, 2],
    env: {
      ...env,
      PWD: source.cwd,
      INIT_CWD: source.cwd,
      HOST: host,
      PORT: String(port),
      ACCESSLINT_REVISION: source.revision,
    },
  });
  let result: T;
  try {
    await once(child, "spawn");
    const deadline = Date.now() + timeoutMs;
    while (!(await listening(port))) {
      checkServer(child, signal);
      if (Date.now() >= deadline)
        throw new Error(`Timed out waiting for preview on ${host}:${port}`);
      await sleep(100);
    }
    checkServer(child, signal);
    result = await audit(`http://${host}:${port}`);
    checkServer(child, signal);
    if (!(await listening(port))) throw new Error("Preview stopped during the audit");
  } finally {
    await stopServer(child);
  }
  if (await listening(port)) throw new Error("Could not confirm ownership of the preview port");
  return result;
}

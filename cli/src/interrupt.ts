export class Interrupted extends Error {
  constructor(readonly signal: NodeJS.Signals) {
    super("Interrupted");
  }
}

export async function withInterrupt<T>(
  run: (signal: AbortSignal, interrupt: (name: NodeJS.Signals) => void) => Promise<T>,
) {
  const controller = new AbortController();
  const interrupt = (name: NodeJS.Signals) => controller.abort(new Interrupted(name));
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  process.on("SIGHUP", interrupt);
  try {
    const result = await run(controller.signal, interrupt);
    controller.signal.throwIfAborted();
    return result;
  } catch (error) {
    controller.signal.throwIfAborted();
    throw error;
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    process.off("SIGHUP", interrupt);
  }
}

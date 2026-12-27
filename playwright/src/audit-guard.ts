import type { Frame, JSHandle, Page } from "@playwright/test";

function observeDocument(includeShadowDom: boolean) {
  let changed = false;
  const observer = new MutationObserver((records) => {
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const next = records[index + 1];
      if (
        record.addedNodes.length === 1 &&
        record.removedNodes.length === 0 &&
        next?.target === record.target &&
        next.addedNodes.length === 0 &&
        next.removedNodes.length === 1 &&
        next.removedNodes[0] === record.addedNodes[0]
      ) {
        index++;
        continue;
      }
      changed = true;
      observer.disconnect();
      return;
    }
  });

  const roots: (Document | ShadowRoot)[] = [document];
  for (const root of roots) {
    observer.observe(root, {
      childList: true,
      attributes: true,
      characterData: true,
      subtree: true,
    });
    if (!includeShadowDom) continue;
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
    }
  }
  return () => {
    observer.disconnect();
    return changed;
  };
}

export class AuditGuard {
  private observers: JSHandle<() => boolean>[] = [];

  async watch(target: Page | Frame, includeShadowDom: boolean) {
    this.observers.push(await target.evaluateHandle(observeDocument, includeShadowDom));
  }

  async stop() {
    const changes = await Promise.all(
      this.observers.map(async (handle) => {
        try {
          return await handle.evaluate((stop) => stop());
        } catch {
          return true;
        } finally {
          await handle.dispose();
        }
      }),
    );
    return changes.some(Boolean);
  }
}

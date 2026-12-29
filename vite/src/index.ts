import { fileURLToPath } from "node:url";
import type {} from "@vitejs/devtools-kit";
import type { Plugin } from "vite";

const clientPath = "@accesslint/client.js";
const dockPath = "@accesslint/dock.js";

export default function accesslint(): Plugin {
  return {
    name: "accesslint",
    apply: "serve",
    resolveId(id) {
      if (id === "/" + clientPath) return fileURLToPath(new URL("./client.js", import.meta.url));
      if (id === "/" + dockPath) return fileURLToPath(new URL("./dock.js", import.meta.url));
    },
    transformIndexHtml(_html, { server }) {
      if (!server) return [];
      return [
        {
          tag: "script",
          attrs: { type: "module", src: server.config.base + clientPath },
          injectTo: "head-prepend",
        },
      ];
    },
    devtools: {
      setup({ docks, viteConfig }) {
        docks.register({
          id: "accesslint",
          title: "AccessLint",
          description: "Check the current page for accessibility issues",
          icon: "ph:person-arms-spread",
          category: "web",
          when: "clientType == embedded",
          type: "action",
          action: { importFrom: viteConfig.base + dockPath },
        });
      },
    },
  };
}

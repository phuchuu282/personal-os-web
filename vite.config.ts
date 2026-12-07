import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Builds sw.js, which needs to know the names of all files of this version. */
function serviceWorker(): Plugin {
  return {
    name: "service-worker",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const hash = createHash("sha256");
      const files: string[] = [];
      for (const [name, output] of Object.entries(bundle)) {
        // Every browser that can install the app reads .woff2.
        if (name.endsWith(".woff")) continue;
        files.push(name);
        hash
          .update(name)
          .update(output.type === "chunk" ? output.code : output.source);
      }
      for (const name of readdirSync("public")) {
        files.push(name);
        hash.update(name).update(readFileSync(join("public", name)));
      }
      const template = readFileSync("scripts/sw.js", "utf8");
      hash.update(template);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template
          .replace("__VERSION__", hash.digest("hex").slice(0, 12))
          .replace("__FILES__", JSON.stringify(files.sort(), null, 2)),
      });
    },
  };
}

/**
 * The browser keeps an access token, so be strict: run only our own code, and talk to
 * nobody but GitHub. The calendar and the dialogs add styles of their own, so those are
 * allowed. Left out in development, where Vite injects scripts of its own.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: {
          "http-equiv": "Content-Security-Policy",
          content:
            "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.github.com; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; form-action 'none'",
        },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker(), contentSecurityPolicy()],
  // Relative paths, so the build also works from a GitHub Pages subfolder.
  base: "./",
  // One file on purpose: an open page could not load a missing part of itself after a new
  // version went online. The service worker keeps the file on the device.
  build: { chunkSizeWarningLimit: 1300 },
  // The project sits in a Dropbox folder that is also an Obsidian vault. Their file
  // watchers lock Vite's cache while it is being renamed (EBUSY, blank page), so
  // keep the cache outside.
  cacheDir: join(tmpdir(), "personal-os-vite"),
  // localStorage belongs to one address. If the port moved, the data would seem
  // to vanish, so fail instead of picking another port.
  server: { host: "localhost", port: 5190, strictPort: true },
});

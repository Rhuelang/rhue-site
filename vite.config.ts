import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import solid from "vite-plugin-solid";
import { rhueContent } from "./scripts/content";

// the playground's wasm only exists after bun run wasm, which needs rust. without
// it the site still builds and the playground just says it wasn't built, so
// checking a docs change (rhue's site.yml) doesn't need a whole toolchain
const WASM = resolve(import.meta.dirname, "src/playground/wasm");
const MISSING = "\0rhue-wasm-missing";

function optionalWasm(): Plugin {
  return {
    name: "optional-wasm",
    enforce: "pre",
    resolveId(id) {
      if (existsSync(resolve(WASM, "rhue_playground.js"))) return;
      if (/\/wasm\/rhue_playground_bg\.wasm\?url$/.test(id)) return MISSING + "-url";
      if (/\/wasm\/rhue_playground\.js$/.test(id)) return MISSING;
    },
    load(id) {
      if (id === MISSING + "-url") return "export default '/missing.wasm';";
      if (id !== MISSING) return;
      this.warn("src/playground/wasm isn't built, the playground won't start (bun run wasm)");
      const fail = "() => { throw new Error(\"the playground's wasm wasn't built into this deploy\") }";
      return `const fail = ${fail};
export default async function init() { fail(); }
export class Lang { constructor() { fail(); } }
export const configure = fail, run = fail, evaluate = fail, rhue_version = fail, token_legend = fail;`;
    },
  };
}

// same as public/_headers, so the debugger works under vite too
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineConfig({
  plugins: [optionalWasm(), solid(), rhueContent()],
  server: { headers: isolation },
  preview: { headers: isolation },
  worker: { format: "es", plugins: () => [optionalWasm()] },
  build: {
    outDir: "dist",
    target: "es2022",
    // mermaid's and monaco's chunks are huge but only load on the pages using them
    chunkSizeWarningLimit: 4096,
  },
});

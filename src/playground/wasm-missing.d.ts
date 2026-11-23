// what tsc sees when src/playground/wasm/ hasn't been built (no rust around, say
// rhue's CI checking a docs change against the site). the real d.ts wins when
// it's there. keep this in step with what playground/src/lib.rs exports
declare module "*/wasm/rhue_playground.js" {
  export default function init(opts?: { module_or_path: WebAssembly.Module | BufferSource | URL | string }): Promise<unknown>;
  export class Lang {
    constructor();
    [method: string]: any;
  }
  export function configure(cfg: unknown): string;
  export function run(mode: string, breakpoints: string): Promise<string>;
  export function evaluate(source: string): Promise<string>;
  export function rhue_version(): string;
  export function token_legend(): string;
}

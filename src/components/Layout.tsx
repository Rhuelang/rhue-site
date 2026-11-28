import { createEffect, createSignal, For, type JSX, on, onCleanup, Show } from "solid-js";
import { A, useLocation } from "@solidjs/router";
import content from "virtual:rhue-content";
import { Button, IconButton } from "../aalto";
import { theme, toggleTheme } from "../lib/site";

export const REPO_URL = `https://github.com/${content.meta.repo}`;
export const CRATES_URL = "https://crates.io/crates/rhue";
export const DOCS_URL = "https://docs.rs/rhue";

const PAGES = [
  { href: "/", label: "Home", icon: "home", end: true },
  { href: "/learn", label: "Learn", icon: "school" },
  { href: "/design", label: "Design notes", icon: "architecture" },
  { href: "/changelog", label: "Changelog", icon: "history" },
  { href: "/playground", label: "Playground", icon: "play_arrow" },
];

export function SiteHeader() {
  const [open, setOpen] = createSignal(false);
  const loc = useLocation();
  let menuBtn!: HTMLButtonElement;
  let panel!: HTMLDivElement;

  // close on navigating, and on escape (focus back to the button that opened it)
  createEffect(on(() => loc.pathname, () => setOpen(false), { defer: true }));
  const close = () => { setOpen(false); menuBtn?.focus(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && open()) close(); };
  document.addEventListener("keydown", onKey);
  onCleanup(() => document.removeEventListener("keydown", onKey));
  // no scrolling the page behind it
  createEffect(() => {
    document.documentElement.classList.toggle("menu-open", open());
    if (open()) queueMicrotask(() => panel?.querySelector<HTMLElement>("a, button")?.focus());
  });

  const themeLabel = () => (theme() === "dark" ? "Switch to light theme" : "Switch to dark theme");

  return (
    <header class="site-header">
      <div class="wrap">
        <A href="/" class="brand" end>
          <img src="/brand/file-icon.svg" alt="" width="30" height="30" />
          Rhue
        </A>
        <nav class="site-nav" aria-label="Site">
          <For each={PAGES}>{(p) => <A href={p.href} end={p.end} activeClass="active">{p.label}</A>}</For>
        </nav>
        <div class="header-actions">
          <IconButton class="theme-btn" icon={theme() === "dark" ? "light_mode" : "dark_mode"} label={themeLabel()} onClick={toggleTheme} />
          <button ref={menuBtn} type="button" class="aa-sl aa-ibtn aa-ibtn-standard menu-btn" aria-label="Menu" title="Menu"
            aria-expanded={open()} aria-controls="site-menu" onClick={() => setOpen(!open())}>
            <span class="aa-icon" aria-hidden="true">menu</span>
          </button>
        </div>
      </div>

      {/* phones: the nav, the project links and the theme switch in a side menu */}
      <div class="site-menu-scrim" classList={{ "is-open": open() }} onClick={close} aria-hidden="true" />
      <div ref={panel} id="site-menu" class="site-menu aa-drawer is-modal" classList={{ "is-open": open() }}
        role="dialog" aria-modal="true" aria-label="Menu" inert={open() ? undefined : true}>
        <div class="site-menu-head">
          <span class="brand"><img src="/brand/file-icon.svg" alt="" width="26" height="26" />Rhue</span>
          <IconButton icon="close" label="Close menu" onClick={close} />
        </div>
        <p class="aa-drawer-h">Pages</p>
        <For each={PAGES}>{(p) => (
          <A href={p.href} end={p.end} class="aa-drawer-item" activeClass="is-active">
            <span class="aa-icon" aria-hidden="true">{p.icon}</span><span class="l">{p.label}</span>
          </A>
        )}</For>
        <p class="aa-drawer-h">Project</p>
        <a class="aa-drawer-item" href={REPO_URL} rel="noopener"><span class="aa-icon" aria-hidden="true">code</span><span class="l">GitHub</span></a>
        <a class="aa-drawer-item" href={CRATES_URL} rel="noopener"><span class="aa-icon" aria-hidden="true">package_2</span><span class="l">Crates.io</span></a>
        <a class="aa-drawer-item" href={DOCS_URL} rel="noopener"><span class="aa-icon" aria-hidden="true">menu_book</span><span class="l">Docs.rs</span></a>
        <div class="site-menu-foot">
          <button type="button" class="aa-drawer-item" onClick={toggleTheme}>
            <span class="aa-icon" aria-hidden="true">{theme() === "dark" ? "light_mode" : "dark_mode"}</span>
            <span class="l">{theme() === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const m = content.meta;
  return (
    <footer class="site-footer">
      <div class="wrap">
        <span>
          Rhue v{m.version} is MIT or Apache-2.0, your pick.
          <Show when={m.commit}>
            {" "}Built from <a class="mono" href={`${REPO_URL}/commit/${m.commit}`} rel="noopener">{m.commit!.slice(0, 7)}</a>.
          </Show>
        </span>
        <nav aria-label="Project links">
          <A href="/learn">Learn</A>
          <A href="/playground">Playground</A>
          <A href="/design">Design notes</A>
          <A href="/changelog">Changelog</A>
          <a href={REPO_URL} rel="noopener">GitHub</a>
          <a href={CRATES_URL} rel="noopener">crates.io</a>
          <a href={DOCS_URL} rel="noopener">docs.rs</a>
          <a href="https://github.com/rhuelang/rhue-site" rel="noopener">Site source</a>
        </nav>
      </div>
    </footer>
  );
}

export function Layout(props: { children?: JSX.Element }) {
  // the playground fills the window, a footer under it would just be in the way
  const app = () => useLocation().pathname.startsWith("/playground");
  return (
    <>
      <SiteHeader />
      <main id="top" classList={{ "is-app": app() }}>{props.children}</main>
      <Show when={!app()}><SiteFooter /></Show>
    </>
  );
}

/** A button that navigates. Aalto's Button is a <button>, links want an <a>. */
export function LinkButton(props: { href: string; variant?: "primary" | "secondary" | "ghost" | "outline"; size?: "s" | "m" | "l"; icon?: string; external?: boolean; onClick?: (e: MouseEvent) => void; children: JSX.Element }) {
  const cls = () => `aa-sl aa-btn aa-btn-${props.variant ?? "secondary"} aa-btn-${props.size ?? "m"}`;
  const inner = () => (
    <>
      <Show when={props.icon}><span class="aa-icon" aria-hidden="true">{props.icon}</span></Show>
      {props.children}
    </>
  );
  return (
    <Show when={!props.external && props.href.startsWith("/")} fallback={<a class={cls()} href={props.href} rel="noopener" onClick={props.onClick}>{inner()}</a>}>
      <A class={cls()} href={props.href} onClick={props.onClick}>{inner()}</A>
    </Show>
  );
}

export { Button };

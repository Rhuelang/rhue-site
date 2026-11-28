import { createEffect, createSignal, For, type JSX, on, onCleanup, Show } from "solid-js";
import { glide, glideToId } from "../lib/site";

// ─ Docs Layout ───────────────────────────────────────────────────────────────
// the luau.org-style layout learn and the design notes share: a sidebar down the
// left (a pinned menu on phones), the page in the middle, "on this page" down the right

export interface TocItem { id: string; text: string; sub?: boolean }

/** Which heading you're reading (the last one above the top third of the window), and whether the title's scrolled away. */
export function useDocsSpy(items: () => TocItem[]) {
  const [current, setCurrent] = createSignal("overview");
  const [past, setPast] = createSignal(false);
  const spy = () => {
    const list = items();
    let cur = "overview";
    for (const t of list) {
      const el = document.getElementById(t.id);
      if (el && !el.closest("[hidden]") && el.getBoundingClientRect().top <= window.innerHeight * 0.3) cur = t.id;
    }
    // too short to reach the line, the bottom of the page counts as the last one
    if (list.length && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) cur = list[list.length - 1].id;
    setCurrent(cur);
    setPast(window.scrollY > window.innerHeight * 0.6);
  };
  window.addEventListener("scroll", spy, { passive: true });
  onCleanup(() => window.removeEventListener("scroll", spy));
  return { current, past, spy };
}

/** The left column. On phones it's a bar pinned to the top that opens into the same list. */
export function DocsSide(props: { label: string; title: string; closeOn?: () => unknown; children: JSX.Element }) {
  const [open, setOpen] = createSignal(false);
  if (props.closeOn) createEffect(on(props.closeOn, () => setOpen(false)));
  return (
    <aside class="docs-side" classList={{ "is-open": open() }}>
      <button type="button" class="docs-menu aa-sl" aria-expanded={open()} onClick={() => setOpen(!open())}>
        <span class="aa-icon" aria-hidden="true">menu</span>
        <span>{props.title}</span>
        <span class="aa-icon docs-menu-chev" aria-hidden="true">expand_more</span>
      </button>
      <nav class="docs-nav aa-scroll" aria-label={props.label} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
        {props.children}
      </nav>
    </aside>
  );
}

/** A collapsible group in the sidebar. */
export function DocsGroup(props: { label: string; children: JSX.Element }) {
  return (
    <details class="docs-group" open>
      <summary>{props.label}<span class="aa-icon" aria-hidden="true">expand_more</span></summary>
      {props.children}
    </details>
  );
}

/** "On this page", following the spy. Overview goes back to the top. */
export function DocsToc(props: { items: TocItem[]; current: string }) {
  return (
    <aside class="docs-toc" aria-label="On this page">
      <Show when={props.items.length}>
        <h2>On this page</h2>
        <a href="#overview" classList={{ active: props.current === "overview" }} onClick={(e) => { e.preventDefault(); glide(0); }}>Overview</a>
        <For each={props.items}>{(t) => (
          <a href={"#" + t.id} classList={{ active: props.current === t.id, "is-sub": !!t.sub }} onClick={(e) => { if (glideToId(t.id)) e.preventDefault(); }}>{t.text}</a>
        )}</For>
      </Show>
    </aside>
  );
}

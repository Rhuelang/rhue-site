import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import { A, Navigate, useLocation, useParams } from "@solidjs/router";
import learn from "virtual:rhue-content/learn";
import { LinkButton, REPO_URL } from "../components/Layout";
import { Prose } from "../components/Prose";
import { glide, glideToId, useTitle } from "../lib/site";

// laid out like luau.org: every page down the left in groups, the page in the
// middle, "on this page" on the right, previous and next at the bottom

type Page = import("../../scripts/content").LearnPage;
type Link = import("../../scripts/content").LearnLink;
const PAGES = learn.flatMap((g) => g.items.filter((i): i is Page => i.kind === "page"));

export default function Learn() {
  const params = useParams<{ slug?: string }>();
  const loc = useLocation();
  const index = createMemo(() => PAGES.findIndex((p) => p.slug === params.slug));
  const page = () => PAGES[index()] as Page | undefined;
  useTitle(() => page()?.title ?? "Learn");

  // the toc follows whichever section is under the top third of the window
  const [current, setCurrent] = createSignal("overview");
  // the back-to-top bar shows up once the title's mostly scrolled away
  const [past, setPast] = createSignal(false);
  const spy = () => {
    const p = page();
    if (!p) return;
    let cur = "overview";
    for (const t of p.toc) {
      const el = document.getElementById(t.id);
      if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.3) cur = t.id;
    }
    // too short to reach the line, the bottom of the page counts as the last one
    if (p.toc.length && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) cur = p.toc[p.toc.length - 1].id;
    setCurrent(cur);
    setPast(window.scrollY > window.innerHeight * 0.6);
  };
  window.addEventListener("scroll", spy, { passive: true });
  onCleanup(() => window.removeEventListener("scroll", spy));

  // new page: back to the top, or wherever the link's #hash points
  createEffect(on(() => params.slug, () => {
    requestAnimationFrame(() => {
      if (!loc.hash || !glideToId(decodeURIComponent(loc.hash.slice(1)))) window.scrollTo({ top: 0 });
      spy();
    });
  }));

  const [menuOpen, setMenuOpen] = createSignal(false);
  createEffect(on(() => params.slug, () => setMenuOpen(false)));

  return (
    <Show when={params.slug} fallback={<Navigate href={`/learn/${PAGES[0].slug}`} />}>
      <div class="docs">
        <aside class="docs-side" classList={{ "is-open": menuOpen() }}>
          <button type="button" class="docs-menu aa-sl" aria-expanded={menuOpen()} onClick={() => setMenuOpen(!menuOpen())}>
            <span class="aa-icon" aria-hidden="true">menu</span>
            <span>{page()?.title ?? "Learn"}</span>
            <span class="aa-icon docs-menu-chev" aria-hidden="true">expand_more</span>
          </button>
          <nav class="docs-nav aa-scroll" aria-label="Learn">
            <For each={learn}>{(g) => (
              <details class="docs-group" open>
                <summary>{g.label}<span class="aa-icon" aria-hidden="true">expand_more</span></summary>
                <For each={g.items}>{(item) => (
                  <Show
                    when={item.kind === "page" && item}
                    fallback={(() => {
                      const l = item as Link;
                      return l.external
                        ? <a class="docs-link" href={l.href} rel="noopener">{l.title}<span class="aa-icon" aria-hidden="true">open_in_new</span></a>
                        : <A class="docs-link" href={l.href}>{l.title}</A>;
                    })()}
                  >
                    {(p) => (
                      <A class="docs-link" href={`/learn/${p().slug}`} classList={{ active: p().slug === params.slug }} aria-current={p().slug === params.slug ? "page" : undefined}>
                        {p().title}
                      </A>
                    )}
                  </Show>
                )}</For>
              </details>
            )}</For>
          </nav>
        </aside>

        <Show
          when={page()}
          fallback={
            <article class="docs-main">
              <div class="card empty">
                <span class="tile-icon"><span class="aa-icon" aria-hidden="true">search_off</span></span>
                <h2 style={{ margin: 0, "font-size": "16px" }}>No page called "{params.slug}"</h2>
                <LinkButton href="/learn">Back to the start</LinkButton>
              </div>
            </article>
          }
        >
          {(p) => (
            <>
              <article class="docs-main">
                <header class="docs-head">
                  <h1 id="overview">{p().title}</h1>
                  <Show when={p().intro}><p class="docs-lead" innerHTML={p().intro} /></Show>
                </header>
                <Prose html={p().html} class="docs-prose" />

                <a class="docs-edit" href={p().source.startsWith("http") ? p().source : `${REPO_URL}/blob/main/${p().source}`} rel="noopener">
                  <span class="aa-icon" aria-hidden="true">edit</span>Edit page
                </a>
                <nav class="docs-pager" aria-label="Other pages">
                  <Show when={PAGES[index() - 1]} fallback={<span />}>
                    {(prev) => (
                      <A href={`/learn/${prev().slug}`} class="docs-pager-card">
                        <span class="aa-icon" aria-hidden="true">arrow_back</span>
                        <span><small>Previous</small>{prev().title}</span>
                      </A>
                    )}
                  </Show>
                  <Show when={PAGES[index() + 1]} fallback={<span />}>
                    {(next) => (
                      <A href={`/learn/${next().slug}`} class="docs-pager-card is-next">
                        <span><small>Next</small>{next().title}</span>
                        <span class="aa-icon" aria-hidden="true">arrow_forward</span>
                      </A>
                    )}
                  </Show>
                </nav>
              </article>

              {/* the floating bar from the home page, here just a way back up */}
              <div class="snav docs-top" classList={{ "is-hidden": !past() }} aria-hidden={!past()}>
                <nav aria-label="Back to top">
                  <button type="button" class="aa-sl aa-seg-btn snav-top" aria-label="Back to top" title="Back to top" tabindex={past() ? 0 : -1} onClick={() => glide(0)}>
                    <span class="aa-icon" aria-hidden="true">arrow_upward</span>
                    <Show when={current() !== "overview" && p().toc.find((t) => t.id === current())}>
                      {(t) => <><span class="snav-sep" aria-hidden="true" /><span class="snav-here">{t().text}</span></>}
                    </Show>
                  </button>
                </nav>
              </div>

              <aside class="docs-toc" aria-label="On this page">
                <Show when={p().toc.length}>
                  <h2>On this page</h2>
                  <a href="#overview" classList={{ active: current() === "overview" }} onClick={(e) => { e.preventDefault(); glide(0); }}>Overview</a>
                  <For each={p().toc}>{(t) => (
                    <a href={"#" + t.id} classList={{ active: current() === t.id }} onClick={(e) => { if (glideToId(t.id)) e.preventDefault(); }}>{t.text}</a>
                  )}</For>
                </Show>
              </aside>
            </>
          )}
        </Show>
      </div>
    </Show>
  );
}

import { createEffect, createMemo, For, on, Show } from "solid-js";
import { A, Navigate, useLocation, useParams } from "@solidjs/router";
import learn from "virtual:rhue-content/learn";
import { LinkButton, REPO_URL } from "../components/Layout";
import { Prose } from "../components/Prose";
import { SectionNav } from "../components/SectionNav";
import { DocsGroup, DocsSide, DocsToc, useDocsSpy } from "../components/Docs";
import { glideToId, useTitle } from "../lib/site";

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

  const { current, past, spy } = useDocsSpy(() => page()?.toc ?? []);

  // new page: back to the top, or wherever the link's #hash points
  createEffect(on(() => params.slug, () => {
    requestAnimationFrame(() => {
      if (!loc.hash || !glideToId(decodeURIComponent(loc.hash.slice(1)))) window.scrollTo({ top: 0 });
      spy();
    });
  }));

  return (
    <Show when={params.slug} fallback={<Navigate href={`/learn/${PAGES[0].slug}`} />}>
      <div class="docs">
        <DocsSide label="Learn" title={page()?.title ?? "Learn"} closeOn={() => params.slug}>
          <For each={learn}>{(g) => (
            <DocsGroup label={g.label}>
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
            </DocsGroup>
          )}</For>
        </DocsSide>

        <Show
          when={page()}
          fallback={
            <article class="docs-main">
              <div class="card empty">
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
                  Edit page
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

              {/* the floating bar from the home page: back to top and where you are, a strip on phones */}
              <Show when={p().slug} keyed>
                <SectionNav compact shown={past} sections={[{ id: "overview", label: "Overview" }, ...p().toc.map((t) => ({ id: t.id, label: t.text }))]} />
              </Show>

              <DocsToc items={p().toc} current={current()} />
            </>
          )}
        </Show>
      </div>
    </Show>
  );
}

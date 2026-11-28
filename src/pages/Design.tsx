import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";
import { A } from "@solidjs/router";
import design from "virtual:rhue-content/design";
import { TextField } from "../aalto";
import { DOCS_URL, REPO_URL } from "../components/Layout";
import { DocsGroup, DocsSide, DocsToc, type TocItem, useDocsSpy } from "../components/Docs";
import { Prose } from "../components/Prose";
import { SectionNav } from "../components/SectionNav";
import { glideToId, useTitle } from "../lib/site";

// the same layout as learn: the three parts down the left, the notes in the middle,
// and every milestone's decisions down the right so you can jump through the history

const DECISIONS = "key-decisions";

export default function Design() {
  const d = design;
  useTitle(() => "Design notes");
  const [query, setQuery] = createSignal("");
  const [shown, setShown] = createSignal(d.decisions);
  const [hiddenGroups, setHiddenGroups] = createSignal(new Set<string>());
  let body!: HTMLDivElement;

  // the milestone groups sit under "Key decisions" on the right, the other parts around them
  const toc = createMemo<TocItem[]>(() => d.toc.flatMap((t) =>
    t.id === DECISIONS
      ? [t, ...d.groups.filter((g) => !hiddenGroups().has(g.id)).map((g) => ({ ...g, sub: true }))]
      : [t],
  ));
  const { current, past, spy } = useDocsSpy(toc);
  // the sidebar only has the three parts, so a milestone counts as key decisions there
  const part = () => (d.groups.some((g) => g.id === current()) ? DECISIONS : current());

  // filter the decisions in place, they're plain html from the build
  createEffect(() => {
    const q = query().trim().toLowerCase();
    let n = 0;
    const empty = new Set<string>();
    body.querySelectorAll<HTMLElement>(".md-group").forEach((group) => {
      let inGroup = 0;
      group.querySelectorAll<HTMLElement>(".md-decision").forEach((el) => {
        const hit = !q || el.textContent!.toLowerCase().includes(q) || group.querySelector("h3")!.textContent!.toLowerCase().includes(q);
        el.hidden = !hit;
        if (hit) inGroup++;
      });
      group.hidden = inGroup === 0;
      if (!inGroup) empty.add(group.querySelector("h3")!.id);
      n += inGroup;
    });
    setShown(n);
    setHiddenGroups(empty);
    requestAnimationFrame(spy);
  });

  onMount(() => requestAnimationFrame(() => {
    if (location.hash) glideToId(decodeURIComponent(location.hash.slice(1)));
    spy();
  }));

  const jump = (id: string) => (e: MouseEvent) => { if (glideToId(id)) e.preventDefault(); };

  return (
    <div class="docs">
      <DocsSide label="Design notes" title={d.toc.find((t) => t.id === part())?.text ?? d.title}>
        <DocsGroup label={d.title}>
          <For each={d.toc}>{(t) => (
            <a class="docs-link" href={"#" + t.id} classList={{ active: part() === t.id }} onClick={jump(t.id)}>{t.text}</a>
          )}</For>
        </DocsGroup>
        <DocsGroup label="Reference">
          <A class="docs-link" href="/learn">Learn</A>
          <A class="docs-link" href="/changelog">Changelog</A>
          <a class="docs-link" href={DOCS_URL} rel="noopener">Rust API on docs.rs<span class="aa-icon" aria-hidden="true">open_in_new</span></a>
        </DocsGroup>
      </DocsSide>

      <article class="docs-main">
        <header class="docs-head">
          <h1 id="overview">{d.title}</h1>
          <Show when={d.intro}><p class="docs-lead" innerHTML={d.intro} /></Show>
          <Show when={d.decisions > 0}>
            <div class="filter-row">
              <TextField
                label="Filter key decisions"
                placeholder="coroutines, GC, M19…"
                leadingIcon="search"
                value={query()}
                onChange={setQuery}
                style={{ flex: "1 1 280px" }}
              />
              <span class="filter-count">{shown()} of {d.decisions}</span>
            </div>
          </Show>
        </header>
        <div ref={body}>
          <Prose html={d.html} class="docs-prose design-prose" />
        </div>
        <a class="docs-edit" href={`${REPO_URL}/blob/main/docs/DESIGN.md`} rel="noopener">Edit page</a>
      </article>

      {/* rebuilt when the filter hides a milestone, it reads its sections once */}
      <Show when={toc()} keyed>{(items) => (
        <SectionNav compact shown={past} sections={[{ id: "overview", label: "Overview" }, ...items.map((t) => ({ id: t.id, label: t.text }))]} />
      )}</Show>
      <DocsToc items={toc()} current={current()} />
    </div>
  );
}

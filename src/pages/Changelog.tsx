import { createEffect, createMemo, For, on, Show } from "solid-js";
import { A, Navigate, useLocation, useParams } from "@solidjs/router";
import changelog from "virtual:rhue-content/changelog";
import { Pill } from "../aalto";
import { LinkButton, REPO_URL } from "../components/Layout";
import { DocsGroup, DocsSide, DocsToc, useDocsSpy } from "../components/Docs";
import { Prose } from "../components/Prose";
import { SectionNav } from "../components/SectionNav";
import { glideToId, useTitle } from "../lib/site";

// the same layout as learn: releases and milestones down the left, the entry in
// the middle, its sections down the right, older and newer at the bottom

const ENTRIES = changelog.entries;
const GROUPS = [
  { label: "Releases", entries: ENTRIES.filter((e) => e.kind === "release") },
  { label: "Milestones", entries: ENTRIES.filter((e) => e.kind === "milestone") },
].filter((g) => g.entries.length);

export default function Changelog() {
  const params = useParams<{ slug?: string }>();
  const loc = useLocation();
  const index = createMemo(() => ENTRIES.findIndex((e) => e.slug === params.slug));
  const entry = () => ENTRIES[index()];
  useTitle(() => (entry() ? `${entry()!.tag}: ${entry()!.title}` : "Changelog"));

  const { current, past, spy } = useDocsSpy(() => entry()?.toc ?? []);

  // new entry: back to the top, or wherever the link's #hash points
  createEffect(on(() => params.slug, () => {
    requestAnimationFrame(() => {
      if (!loc.hash || !glideToId(decodeURIComponent(loc.hash.slice(1)))) window.scrollTo({ top: 0 });
      spy();
    });
  }));

  // the newest one is the changelog's front page
  const latest = ENTRIES[0];

  return (
    <Show
      when={ENTRIES.length}
      fallback={
        <div class="wrap">
          <div class="card empty" style={{ margin: "48px 0 96px" }}>
            <h2 style={{ margin: 0, "font-size": "16px" }}>No changelogs yet</h2>
            <p class="muted" style={{ margin: 0 }}>Once the rhue repo has a changelog/ folder (or a CHANGELOG.md), it shows up here.</p>
          </div>
        </div>
      }
    >
      <Show when={params.slug} fallback={<Navigate href={`/changelog/${latest.slug}`} />}>
        <div class="docs">
          <DocsSide label="Changelog" title={entry() ? `${entry()!.tag} · ${entry()!.title}` : "Changelog"} closeOn={() => params.slug}>
            <For each={GROUPS}>{(g) => (
              <DocsGroup label={g.label}>
                <For each={g.entries}>{(e) => (
                  <A class="docs-link changelog-link" href={`/changelog/${e.slug}`} classList={{ active: e.slug === params.slug }} aria-current={e.slug === params.slug ? "page" : undefined}>
                    <span class="changelog-tag">{e.tag}</span>
                    <span>{e.title}</span>
                  </A>
                )}</For>
              </DocsGroup>
            )}</For>
          </DocsSide>

          <Show
            when={entry()}
            fallback={
              <article class="docs-main">
                <div class="card empty">
                  <h2 style={{ margin: 0, "font-size": "16px" }}>No release called "{params.slug}"</h2>
                  <LinkButton href="/changelog">Back to the latest</LinkButton>
                </div>
              </article>
            }
          >
            {(e) => (
              <>
                <article class="docs-main">
                  <header class="docs-head">
                    <div class="pill-row">
                      {/* version and date read as one piece */}
                      <span class="pill-join">
                        <Pill variant="brand">{e().kind === "release" ? `v${e().version ?? e().tag}` : e().tag}</Pill>
                        <Show when={e().date}><Pill variant="dashed">{e().date}</Pill></Show>
                      </span>
                      <Show when={e().kind === "milestone" && e().version}><span class="muted" style={{ "font-size": "13px" }}>v{e().version}</span></Show>
                    </div>
                    <h1 id="overview">{e().title}</h1>
                  </header>
                  <Prose html={e().html} class="docs-prose" />

                  <a class="docs-edit" href={`${REPO_URL}/blob/main/${e().file}`} rel="noopener">Edit page</a>
                  <nav class="docs-pager" aria-label="Other releases">
                    <Show when={ENTRIES[index() + 1]} fallback={<span />}>
                      {(older) => (
                        <A href={`/changelog/${older().slug}`} class="docs-pager-card">
                          <span class="aa-icon" aria-hidden="true">arrow_back</span>
                          <span><small>Older</small>{older().tag} · {older().title}</span>
                        </A>
                      )}
                    </Show>
                    <Show when={index() > 0 && ENTRIES[index() - 1]} fallback={<span />}>
                      {(newer) => (
                        <A href={`/changelog/${newer().slug}`} class="docs-pager-card is-next">
                          <span><small>Newer</small>{newer().tag} · {newer().title}</span>
                          <span class="aa-icon" aria-hidden="true">arrow_forward</span>
                        </A>
                      )}
                    </Show>
                  </nav>
                </article>

                <Show when={e().slug} keyed>
                  <SectionNav compact shown={past} sections={[{ id: "overview", label: "Overview" }, ...e().toc.map((t) => ({ id: t.id, label: t.text }))]} />
                </Show>
                <DocsToc items={e().toc} current={current()} />
              </>
            )}
          </Show>
        </div>
      </Show>
    </Show>
  );
}

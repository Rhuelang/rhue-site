// ─ Content ───────────────────────────────────────────────────────────────────
// Reads content/ (what scripts/sync-content.ts pulled out of the rhue repo) at
// build time and hands it to the app as `virtual:rhue-content`. Markdown gets
// rendered here and code gets highlighted here, so the browser ships HTML and
// no markdown parser or shiki.
//
// Anything malformed fails the build with the file and the reason. Better than
// a blank section on rhue.dev.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import { createCssVariablesTheme, createHighlighter, type Highlighter } from "shiki";
import type { Plugin, ViteDevServer } from "vite";

const ROOT = resolve(import.meta.dirname, "..");
const CONTENT = join(ROOT, "content");
const SAMPLES = join(ROOT, "src", "samples");
// learn pages the site writes itself (the introduction), next to the ones from rhue's docs/
const SITE_LEARN = join(ROOT, "src", "learn");

const VIRTUAL = "virtual:rhue-content";

// home page code tabs, in order
const SAMPLE_FILES = [
  { id: "host", label: "Rust host", file: "main.rs" },
  { id: "classes", label: "Classes", file: "account.rhue" },
  { id: "types", label: "Types", file: "cart.rhue" },
  { id: "tasks", label: "Tasks", file: "npc.rs" },
];

// ─ Highlighting ──────────────────────────────────────────────────────────────

// colours come from --shiki-* vars in site.css, so code follows the theme switch
const theme = createCssVariablesTheme({ name: "rhue", variablePrefix: "--shiki-", fontStyle: true });

const LANG_ALIAS: Record<string, string> = {
  rhue: "luau", lua: "luau", luau: "luau",
  rs: "rust", rust: "rust",
  sh: "bash", bash: "bash", shell: "bash", console: "bash",
  ps: "powershell", ps1: "powershell", powershell: "powershell", pwsh: "powershell",
  toml: "toml", json: "json", jsonc: "json",
};

let highlighter: Highlighter | undefined;

async function getHighlighter() {
  highlighter ??= await createHighlighter({
    themes: [theme],
    langs: ["rust", "luau", "toml", "json", "bash", "powershell"],
  });
  return highlighter;
}

function highlight(hl: Highlighter, code: string, lang: string | undefined) {
  const l = LANG_ALIAS[(lang ?? "").toLowerCase()] ?? "text";
  return hl.codeToHtml(code.replace(/\n$/, ""), { lang: l, theme: "rhue" });
}

// ─ Markdown ──────────────────────────────────────────────────────────────────

export const slug = (s: string) =>
  s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[`*_]/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function makeMarked(hl: Highlighter) {
  const md = new Marked({ gfm: true });
  md.use({
    renderer: {
      code({ text, lang }: Tokens.Code) {
        // ```mermaid stays as source, the page draws it (Prose.tsx). the <pre> is what shows until then
        if ((lang ?? "").toLowerCase() === "mermaid") {
          return `<div class="md-mermaid aa-scroll" data-src="${escapeHtml(text)}"><pre>${escapeHtml(text)}</pre></div>\n`;
        }
        // the language rides along so the page can offer "open in playground" on scripts
        const l = LANG_ALIAS[(lang ?? "").toLowerCase()] ?? "text";
        return `<div class="md-code aa-scroll" data-lang="${l}">${highlight(hl, text, lang)}</div>\n`;
      },
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        const id = slug(inner);
        return `<h${depth} id="${id}"><a class="md-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const ext = /^https?:\/\//.test(href);
        // repo-relative links (docs/DESIGN.md, CHANGELOG.md) go to the matching page
        const mapped = mapLink(href);
        const t = title ? ` title="${title}"` : "";
        return `<a href="${mapped}"${t}${ext ? ' rel="noopener"' : ""}>${inner}</a>`;
      },
    },
  });
  return md;
}

const REPO_LINKS: Record<string, string> = {
  "docs/DESIGN.md": "/design",
  "DESIGN.md": "/design",
  "CHANGELOG.md": "/changelog",
};

// docs that point at each other (embedding.md#definitions-files) go to their learn page
function mapLink(href: string) {
  if (REPO_LINKS[href]) return REPO_LINKS[href];
  const m = /^(?:docs\/)?([a-z-]+)\.md(#.*)?$/.exec(href);
  if (m && LEARN_DOCS.includes(m[1])) return `/learn/${m[1]}${m[2] ?? ""}`;
  return href;
}

// lists where every item opens with **Label** become titled cards, and ✅ lists become milestone lists.
// done on the html so marked's own list rendering stays untouched
function decorate(html: string) {
  // a blank line anywhere in the list makes marked wrap every item in <p>, hence the (<p>)?
  html = html.replace(/<ul>\n((?:<li>(?:<p>)?<strong>[\s\S]*?<\/li>\n)+)<\/ul>/g, (all, items: string) => {
    const lis = items.match(/<li>[\s\S]*?<\/li>\n/g) ?? [];
    if (!lis.every((li) => /^<li>(<p>)?<strong>/.test(li))) return all;
    const out = lis.map((li) => {
      const label = /^<li>(?:<p>)?<strong>([\s\S]*?)<\/strong>/.exec(li)?.[1] ?? "";
      return li.replace("<li>", `<li class="md-def" id="d-${slug(label).slice(0, 60)}">`);
    });
    return `<ul class="md-defs">\n${out.join("")}</ul>`;
  });
  html = html.replace(/<ol>\n([\s\S]*?)<\/ol>/g, (all, items: string) => {
    if (!items.includes("✅")) return all;
    // text goes in a span so the number and the mark can sit beside it in a row
    const out = items
      .replace(/<li>(✅\s*)?/g, (_m, done) => (done ? '<li class="md-done"><span>' : '<li class="md-todo"><span>'))
      .replace(/<\/li>/g, "</span></li>");
    return `<ol class="md-milestones">\n${out}</ol>`;
  });
  return html;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const plain = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// ─ Loading ───────────────────────────────────────────────────────────────────

class ContentError extends Error {
  constructor(file: string, why: string) {
    super(`content/${file}: ${why}`);
  }
}

const has = (rel: string) => existsSync(join(CONTENT, rel));
const read = (rel: string) => readFileSync(join(CONTENT, rel), "utf8");

function readJson(rel: string): unknown {
  try {
    return JSON.parse(read(rel));
  } catch (e) {
    throw new ContentError(rel, `isn't valid JSON (${(e as Error).message})`);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const optStr = (o: Record<string, unknown>, k: string, file: string) => {
  const v = o[k];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new ContentError(file, `"${k}" should be a string`);
  return v;
};
const reqStr = (o: Record<string, unknown>, k: string, file: string) => {
  const v = optStr(o, k, file);
  if (!v) throw new ContentError(file, `"${k}" is required`);
  return v;
};

// ─ Design Notes ──────────────────────────────────────────────────────────────

function loadDesign(md: Marked) {
  const src = read("DESIGN.md");
  const doc = loadDoc(md, src, "Design notes");
  const { html, groups, decisions } = groupDecisions(doc.html, milestoneNames(src));
  return { ...doc, html, groups, decisions };
}

/** "5. ✅ Embedding API: typed `register`, …" → 5 → "Embedding API", for the decision group headings. */
function milestoneNames(src: string) {
  const names = new Map<number, string>();
  for (const m of src.matchAll(/^(\d+)\.\s+(?:✅\s*)?(.+)$/gm)) {
    let name = m[2].replace(/`/g, "").split(/:|, | \(/)[0].trim();
    if (name.length > 40) name = name.slice(0, 40).replace(/\s+\S*$/, "") + "…";
    names.set(Number(m[1]), name);
  }
  return names;
}

// the key decisions are one long "**Label (M5).** text" list in DESIGN.md. on the
// page they read better as short sections under a heading per milestone, so each
// one becomes its own block and they get grouped by the milestone in the label.
// unlabelled ones stay with whatever came before them (the first few are M1 to M4)
function groupDecisions(html: string, names: Map<number, string>) {
  const list = /<ul class="md-defs">\n([\s\S]*?)<\/ul>/.exec(html);
  if (!list) return { html, groups: [] as { id: string; text: string }[], decisions: 0 };

  type Group = { id: string; text: string; items: string[] };
  // labels say a milestone (M5) or, since 2.0, a version (2.3). groups go in the
  // order they first show up, and M8 and M9 (interleaved in the doc) merge
  const byKey = new Map<string, Group>();
  let last = "";
  let decisions = 0;
  for (const li of list[1].matchAll(/<li class="md-def" id="([^"]+)">([\s\S]*?)<\/li>\n?/g)) {
    const [, id, inner] = li;
    const head = /^<p><strong>([\s\S]*?)<\/strong>\s*/.exec(inner);
    if (!head) throw new ContentError("DESIGN.md", `key decision ${id} doesn't start with a **label**`);
    const label = head[1];
    const ms = /\(M(\d+)/.exec(label);
    const ver = /\((\d+\.\d+)/.exec(label);
    // "Re-entrant VM (M5)." → "Re-entrant VM", the group heading says which milestone
    const title = label.replace(/\s*\((?:M\d+|\d+\.\d+)[^)]*\)/g, "").replace(/\.\s*$/, "").replace(/\s+:/, ":");
    const body = "<p>" + inner.slice(head[0].length);
    if (ms) last = `m${ms[1]}`;
    else if (ver) last = `v${ver[1]}`;
    const key = last || "m1-m4";
    let g = byKey.get(key);
    if (!g) {
      const n = Number(key.slice(1));
      g = key === "m1-m4" ? { id: key, text: "M1–M4 · Foundations", items: [] }
        : key.startsWith("v") ? { id: key.replace(".", "-"), text: `Version ${key.slice(1)}`, items: [] }
        : { id: key, text: `M${n}${names.has(n) ? " · " + names.get(n) : ""}`, items: [] };
      byKey.set(key, g);
    }
    g.items.push(`<article class="md-decision" id="${id}"><h4>${title}</h4>\n${body}</article>\n`);
    decisions++;
  }
  // milestones by number, then versions in order (the doc puts 2.0 after 3.0)
  const rank = (k: string) => (k === "m1-m4" ? [0, 0] : k.startsWith("m") ? [0, Number(k.slice(1))] : [1, ...k.slice(1).split(".").map(Number)]);
  const groups = [...byKey.entries()]
    .sort(([a], [b]) => {
      const ra = rank(a), rb = rank(b);
      for (let i = 0; i < Math.max(ra.length, rb.length); i++) if ((ra[i] ?? 0) !== (rb[i] ?? 0)) return (ra[i] ?? 0) - (rb[i] ?? 0);
      return 0;
    })
    .map(([, g]) => g);
  const out = groups
    .map((g) => `<section class="md-group"><h3 id="${g.id}"><a class="md-anchor" href="#${g.id}" aria-hidden="true" tabindex="-1">#</a>${escapeHtml(g.text)}</h3>\n${g.items.join("")}</section>\n`)
    .join("");
  return {
    html: html.slice(0, list.index) + `<div class="md-decisions">\n${out}</div>` + html.slice(list.index + list[0].length),
    groups: groups.map(({ id, text }) => ({ id, text })),
    decisions,
  };
}

/** A markdown page: its h1 and first paragraph pulled out for the page header, an h2 table of contents. */
function loadDoc(md: Marked, src: string, fallbackTitle: string) {
  const tokens = md.lexer(src);
  let title = fallbackTitle;
  let intro = "";
  // pull the h1 and the paragraph under it out, the page has its own header for those
  const h1 = tokens.findIndex((t) => t.type === "heading" && (t as Tokens.Heading).depth === 1);
  if (h1 >= 0) {
    title = (tokens[h1] as Tokens.Heading).text;
    const next = tokens.slice(h1 + 1).find((t) => t.type !== "space");
    if (next?.type === "paragraph") {
      intro = md.parseInline((next as Tokens.Paragraph).text) as string;
      tokens.splice(tokens.indexOf(next), 1);
    }
    tokens.splice(h1, 1);
  }
  const toc = tokens
    .filter((t): t is Tokens.Heading => t.type === "heading" && t.depth === 2)
    .map((t) => ({ id: slug(md.parseInline(t.text) as string), text: plain(md.parseInline(t.text) as string) }));
  const html = decorate(md.parser(tokens));
  return { title, intro, toc, html };
}

// ─ Learn ─────────────────────────────────────────────────────────────────────

// laid out like luau.org's docs: groups down the side, one doc per page. a page
// is markdown (from rhue's docs/, or src/learn/ for the site's own), anything
// else in the list is a link somewhere else on the site or off it
type LearnItem = { slug: string; from: "docs" | "site" } | { href: string; title: string; external?: boolean };

export const LEARN: { label: string; items: LearnItem[] }[] = [
  {
    label: "Getting Started",
    items: [
      { slug: "introduction", from: "site" },
      { slug: "language", from: "docs" },
      { slug: "tooling", from: "docs" },
    ],
  },
  {
    label: "Embedding in Rust",
    items: [
      { slug: "embedding", from: "docs" },
      { slug: "class-model", from: "docs" },
      { slug: "migrating", from: "docs" },
    ],
  },
  {
    label: "Reference",
    items: [
      { href: "https://docs.rs/rhue", title: "Rust API on docs.rs", external: true },
      { href: "/design", title: "Design notes" },
      { href: "/changelog", title: "Changelog" },
      { href: "/playground", title: "Playground" },
    ],
  },
];

export interface LearnPage { kind: "page"; slug: string; title: string; intro: string; toc: { id: string; text: string }[]; html: string; source: string }
export interface LearnLink { kind: "link"; href: string; title: string; external: boolean }
export interface LearnGroup { label: string; items: (LearnPage | LearnLink)[] }

const LEARN_DOCS = LEARN.flatMap((g) => g.items.flatMap((i) => ("slug" in i ? [i.slug] : [])));

function loadLearn(md: Marked): LearnGroup[] {
  return LEARN.map((g) => ({
    label: g.label,
    items: g.items.flatMap((i): (LearnPage | LearnLink)[] => {
      if (!("slug" in i)) return [{ kind: "link", href: i.href, title: i.title, external: i.external ?? false }];
      const path = i.from === "site" ? join(SITE_LEARN, `${i.slug}.md`) : join(CONTENT, "learn", `${i.slug}.md`);
      if (!existsSync(path)) return [];
      return [{
        kind: "page",
        slug: i.slug,
        ...loadDoc(md, readFileSync(path, "utf8"), i.slug),
        // where its source lives: rhue's docs/, or this repo for the site's own
        source: i.from === "site" ? `https://github.com/rhuelang/rhue-site/blob/main/src/learn/${i.slug}.md` : `docs/${i.slug}.md`,
      }];
    }),
  })).filter((g) => g.items.length);
}

// ─ Changelog ─────────────────────────────────────────────────────────────────

export interface Entry {
  slug: string;
  tag: string;
  title: string;
  version?: string;
  date?: string;
  summary: string;
  html: string;
  /** its own section headings, for "on this page" */
  toc: { id: string; text: string }[];
  /** where it lives in the rhue repo */
  file: string;
  /** a release (1.0.0) or one of the milestones before them (M5) */
  kind: "release" | "milestone";
}

function headingsOf(html: string) {
  return [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map((m) => ({ id: m[2], text: plain(m[3]).replace(/^#/, "").trim() }));
}
const kindOf = (tag: string) => (/^M\d+$/i.test(tag) ? "milestone" as const : "release" as const);

function summaryOf(html: string) {
  const li = /<li[^>]*>([\s\S]*?)<\/li>/.exec(html)?.[1] ?? /<p>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
  const text = plain(li).replace(/^(Feat|Fix|Chore|Docs|Perf):\s*/i, "").replace(/\s+/g, " ").trim();
  return text.length > 150 ? text.slice(0, 147).replace(/\s+\S*$/, "") + "…" : text;
}

// preferred: changelog/index.json plus one markdown file per release
function loadChangelogFolder(md: Marked) {
  const file = "changelog/index.json";
  const data = readJson(file);
  const list = Array.isArray(data) ? data : isObj(data) ? data.entries : undefined;
  if (!Array.isArray(list)) throw new ContentError(file, 'expected { "entries": [...] }');
  const entries: Entry[] = list.map((raw, i) => {
    if (!isObj(raw)) throw new ContentError(file, `entry ${i} isn't an object`);
    const name = reqStr(raw, "file", file);
    if (!/^[\w.-]+\.md$/.test(name)) throw new ContentError(file, `entry ${i}: "file" should be a plain .md file name, got ${name}`);
    if (!has("changelog/" + name)) throw new ContentError(file, `entry ${i}: changelog/${name} doesn't exist`);
    const html = decorate(md.parse(read("changelog/" + name)) as string);
    const base = name.replace(/\.md$/, "");
    const tag = optStr(raw, "tag", file) ?? base.toUpperCase();
    return {
      slug: slug(base),
      tag,
      title: optStr(raw, "title", file) ?? base,
      version: optStr(raw, "version", file),
      date: optStr(raw, "date", file),
      summary: optStr(raw, "summary", file) ?? summaryOf(html),
      html,
      toc: headingsOf(html),
      file: `changelog/${name}`,
      kind: kindOf(tag),
    };
  });
  return { source: "folder" as const, intro: "", entries };
}

// fallback until the rhue repo has changelog/: split CHANGELOG.md on its "### Thing (milestone N)" headings
function loadChangelogFile(md: Marked) {
  const tokens = md.lexer(read("CHANGELOG.md"));
  const intro: Token[] = [];
  const entries: { meta: Omit<Entry, "html" | "summary" | "toc" | "file" | "kind">; tokens: Token[] }[] = [];
  let version: string | undefined;
  let date: string | undefined;
  let seenVersion = false;

  for (const t of tokens) {
    if (t.type === "heading" && (t as Tokens.Heading).depth === 1) continue;
    if (t.type === "heading" && (t as Tokens.Heading).depth === 2) {
      // "## [0.1.0] - Unreleased"
      const m = /^\[?([^\]\s]+)\]?\s*(?:[-–]\s*(.+))?$/.exec((t as Tokens.Heading).text.trim());
      version = m?.[1];
      date = m?.[2];
      seenVersion = true;
      continue;
    }
    if (t.type === "heading" && (t as Tokens.Heading).depth === 3) {
      const text = (t as Tokens.Heading).text;
      const m = /^(.*?)\s*\(milestone (\d+)\)\s*$/i.exec(text);
      if (m) {
        entries.push({ meta: { slug: "m" + m[2], tag: "M" + m[2], title: m[1], version, date }, tokens: [] });
        continue;
      }
      // "### Changed" and friends belong to the milestone above them
      const cur = entries[entries.length - 1];
      if (cur) { cur.tokens.push({ ...(t as Tokens.Heading), depth: 4 }); continue; }
    }
    if (!seenVersion) intro.push(t);
    else entries[entries.length - 1]?.tokens.push(t);
  }

  const links = (tokens as unknown as { links: Record<string, unknown> }).links;
  const render = (ts: Token[]) => decorate(md.parser(Object.assign(ts, { links }) as never));
  return {
    source: "CHANGELOG.md" as const,
    intro: render(intro),
    entries: entries.map((e) => {
      const html = render(e.tokens);
      return { ...e.meta, html, summary: summaryOf(html), toc: headingsOf(html), file: "CHANGELOG.md", kind: kindOf(e.meta.tag) } satisfies Entry;
    }),
  };
}

function loadChangelog(md: Marked) {
  if (has("changelog/index.json")) {
    const folder = loadChangelogFolder(md);
    if (folder.entries.length) return folder;
  }
  if (has("CHANGELOG.md")) return loadChangelogFile(md);
  return { source: "none" as const, intro: "", entries: [] as Entry[] };
}

// ─ What's Next ───────────────────────────────────────────────────────────────

function loadNext(md: Marked) {
  const file = "changelog/next.json";
  if (!has(file)) return [];
  const data = readJson(file);
  const list = Array.isArray(data) ? data : isObj(data) ? data.items : undefined;
  if (!Array.isArray(list)) throw new ContentError(file, 'expected { "items": [...] }');
  return list.map((raw, i) => {
    if (!isObj(raw)) throw new ContentError(file, `item ${i} isn't an object`);
    return {
      tag: optStr(raw, "tag", file) ?? "",
      title: reqStr(raw, "title", file),
      body: md.parseInline(optStr(raw, "body", file) ?? "") as string,
    };
  });
}

// ─ Benchmarks ────────────────────────────────────────────────────────────────

function loadBench() {
  const file = "bench.json";
  if (!has(file)) return null;
  const data = readJson(file);
  if (!isObj(data) || !Array.isArray(data.rows)) throw new ContentError(file, 'expected { "rows": [...] }');
  const num = (o: Record<string, unknown>, k: string, i: number) => {
    const v = o[k];
    if (v === undefined || v === null) return null;
    if (typeof v !== "number" || !(v > 0)) throw new ContentError(file, `row ${i}: "${k}" should be a positive number of ms`);
    return v;
  };
  return {
    measured: optStr(data, "measured", file) ?? "",
    note: optStr(data, "note", file) ?? "",
    luau: optStr(data, "luau", file) ?? "Luau",
    rhai: optStr(data, "rhai", file) ?? "Rhai",
    rows: data.rows.map((raw, i) => {
      if (!isObj(raw)) throw new ContentError(file, `row ${i} isn't an object`);
      const rhue = num(raw, "rhue", i);
      if (rhue === null) throw new ContentError(file, `row ${i}: "rhue" is required`);
      return { name: reqStr(raw, "name", file), stresses: optStr(raw, "stresses", file) ?? "", rhue, luau: num(raw, "luau", i), rhai: num(raw, "rhai", i) };
    }),
  };
}

// ─ Meta ──────────────────────────────────────────────────────────────────────

function loadMeta() {
  const meta = has("meta.json") ? readJson("meta.json") : {};
  if (!isObj(meta)) throw new ContentError("meta.json", "should be an object");
  return {
    version: optStr(meta, "version", "meta.json") ?? "0.1.0",
    repo: optStr(meta, "repo", "meta.json") ?? "rhuelang/rhue",
    commit: optStr(meta, "commit", "meta.json") ?? null,
    syncedAt: optStr(meta, "syncedAt", "meta.json") ?? null,
  };
}

// ─ Build ─────────────────────────────────────────────────────────────────────

export async function buildContent() {
  const hl = await getHighlighter();
  const md = makeMarked(hl);
  const changelog = loadChangelog(md);
  const meta = loadMeta();
  return {
    meta: { ...meta, milestone: changelog.entries[0]?.tag ?? null },
    design: loadDesign(md),
    learn: loadLearn(md),
    changelog,
    next: loadNext(md),
    bench: loadBench(),
    samples: SAMPLE_FILES.map((s) => ({
      ...s,
      html: highlight(hl, readFileSync(join(SAMPLES, s.file), "utf8"), s.file.endsWith(".rs") ? "rust" : "luau"),
    })),
  };
}

export type RhueContent = Awaited<ReturnType<typeof buildContent>>;

// three modules so the home page doesn't carry the whole design doc around:
//   virtual:rhue-content            meta, roadmap, bench, samples, changelog summaries
//   virtual:rhue-content/design     the design notes
//   virtual:rhue-content/changelog  full changelog entries
//   virtual:rhue-content/learn      the learn pages
const MODULES = [VIRTUAL, VIRTUAL + "/design", VIRTUAL + "/changelog", VIRTUAL + "/learn"];

function pick(c: RhueContent, id: string) {
  if (id.endsWith("/design")) return c.design;
  if (id.endsWith("/learn")) return c.learn;
  if (id.endsWith("/changelog")) return { intro: c.changelog.intro, source: c.changelog.source, entries: c.changelog.entries };
  return {
    meta: c.meta,
    next: c.next,
    bench: c.bench,
    samples: c.samples,
    changelog: { source: c.changelog.source, entries: c.changelog.entries.map(({ html: _, toc: _t, ...e }) => e) },
  };
}

export function rhueContent(): Plugin {
  let cached: Promise<RhueContent> | null = null;
  const get = () => (cached ??= buildContent());
  return {
    name: "rhue-content",
    resolveId: (id) => (MODULES.includes(id) ? "\0" + id : undefined),
    async load(id) {
      if (!id.startsWith("\0" + VIRTUAL)) return;
      // no addWatchFile here, vite turns watched files into imports and a windows
      // path isn't one. configureServer below watches content/ instead
      return `export default ${JSON.stringify(pick(await get(), id.slice(1)))};`;
    },
    configureServer(server: ViteDevServer) {
      // edit content/ or a sample, page reloads with it
      server.watcher.add([CONTENT, SAMPLES, SITE_LEARN]);
      const reload = (file: string) => {
        if (![CONTENT, SAMPLES, SITE_LEARN].some((d) => file.startsWith(d))) return;
        cached = null;
        for (const id of MODULES) {
          const mod = server.moduleGraph.getModuleById("\0" + id);
          if (mod) server.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", reload);
      server.watcher.on("add", reload);
      server.watcher.on("unlink", reload);
    },
  };
}

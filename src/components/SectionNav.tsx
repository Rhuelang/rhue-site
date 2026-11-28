import { createEffect, For, on, onCleanup } from "solid-js";
import { glide, glideToId, useScrollSpy } from "../lib/site";

export interface NavSection { id: string; label: string }

/**
 * The floating bar at the bottom. Blurs in once the first section's on screen and tracks where you are.
 * On phones the sections turn into a strip that keeps the current one in the middle, with the
 * neighbours fading off the edges. Swipe it or tap a neighbour to jump there. `compact` only
 * shows the current section on desktop too (learn, where the toc is already down the side).
 */
export function SectionNav(props: { sections: NavSection[]; compact?: boolean; shown?: () => boolean }) {
  const spy = useScrollSpy(props.sections.map((s) => s.id));
  const active = spy.active;
  // learn decides for itself when the bar shows up
  const past = () => (props.shown ? props.shown() : spy.past());
  let track!: HTMLDivElement;
  let auto = false;                 // the strip's being moved by us, not a swipe
  let target: string | null = null; // a section we're gliding to, don't chase the ones on the way
  let targetUntil = 0;
  let settle = 0;

  const strip = () => track && track.scrollWidth > track.clientWidth + 1;
  const item = (id: string) => track?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);

  // put the current section in the middle of the strip
  const center = (id: string | null, smooth = true) => {
    const el = id && item(id);
    if (!el || !strip()) return;
    const left = el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2;
    // already there means no scroll event, so nothing would clear the flag
    if (Math.abs(track.scrollLeft - left) < 1) return;
    auto = true;
    track.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  };

  const jump = (id: string) => {
    target = id;
    targetUntil = performance.now() + 1500;
    center(id);
    glideToId(id);
  };

  let late = 0;
  createEffect(on([active, past], ([id, shown]) => {
    clearTimeout(late);
    if (target && performance.now() < targetUntil && id !== target) {
      // the page can stop short of the target (the last sections near the bottom), so catch up after
      late = window.setTimeout(() => { target = null; center(active()); }, targetUntil - performance.now());
      return;
    }
    target = null;
    center(id, !!shown);
  }));
  onCleanup(() => clearTimeout(late));

  // a swipe that stops on another section goes there
  const settled = () => {
    if (auto) { auto = false; return; }
    // the browser snaps the strip once on load too, that's not someone swiping a hidden bar
    if (!strip() || !past() || !active()) return;
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best: HTMLElement | null = null;
    for (const el of track.querySelectorAll<HTMLElement>("[data-id]")) {
      if (!best || Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - mid)) best = el;
    }
    const id = best?.dataset.id;
    if (id && id !== active()) jump(id);
  };
  const onScroll = () => { clearTimeout(settle); settle = window.setTimeout(settled, 140); };
  const onResize = () => center(active(), false);
  window.addEventListener("resize", onResize);
  onCleanup(() => { window.removeEventListener("resize", onResize); clearTimeout(settle); });

  return (
    <div class="snav" classList={{ "is-hidden": !past(), "snav-compact": props.compact }} aria-hidden={!past()}>
      <nav aria-label="Jump to section" class="aa-scroll">
        <button type="button" class="aa-sl aa-seg-btn snav-top" aria-label="Back to top" title="Back to top" tabindex={past() ? 0 : -1} onClick={() => glide(0)}>
          <span class="aa-icon" aria-hidden="true">arrow_upward</span>
        </button>
        <span class="snav-sep" aria-hidden="true" />
        <div ref={track} class="snav-track" onScroll={onScroll}>
          <For each={props.sections}>{(s) => (
            <a
              href={"#" + s.id}
              data-id={s.id}
              class="aa-sl aa-seg-btn"
              classList={{ "is-selected": active() === s.id }}
              aria-current={active() === s.id ? "location" : undefined}
              tabindex={past() ? 0 : -1}
              onClick={(e) => { e.preventDefault(); jump(s.id); }}
            >
              {s.label}
            </a>
          )}</For>
        </div>
      </nav>
    </div>
  );
}

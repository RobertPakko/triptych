import { flushSync } from 'react-dom';

/**
 * The "zoom" between a painting on the page and the same painting in a full-screen viewer,
 * done with the View Transitions API: the browser snapshots both and animates one into the other.
 *
 * Exactly one element may carry the shared name at a time. Before the change it is the
 * painting the player clicked; after it, the viewer's image (see ArtImage's `morph` prop).
 * Browsers without the API, or players who prefer reduced motion, just get the change.
 */
export const MORPH_NAME = 'artwork';

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => Promise<void> | void) => { finished: Promise<void> } };

const canMorph = () =>
  typeof document !== 'undefined' &&
  !!(document as ViewTransitionDoc).startViewTransition &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What the viewer can borrow from the clicked painting, so the zoom starts from pixels already on screen. */
export interface MorphOrigin {
  workId: string;
  /** The URL the page was showing, already loaded and decoded. */
  src: string;
  /** Width over height. */
  aspect: number;
}

let origin: { el: HTMLElement; info: MorphOrigin } | null = null;

/** The clicked painting's details, if the viewer is opening (or showing) that same work. */
export function morphOrigin(workId: string): MorphOrigin | null {
  return origin?.info.workId === workId ? origin.info : null;
}

// Not requestAnimationFrame: the browser holds frames back while a transition's update runs.
const tick = () => new Promise<void>((r) => setTimeout(r, 16));

/** Waits for the viewer's image to decode, so the zoom doesn't land on an empty box. */
async function targetReady() {
  const img = document.querySelector<HTMLImageElement>('[data-morph-target] img');
  if (!img) return;
  await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 250))]);
}

/**
 * Open a viewer from `el` (the <img> the player clicked). `open` must render the viewer
 * synchronously (it runs inside flushSync), e.g. a navigate() with router transitions off.
 */
export function morphOpen(el: HTMLImageElement | null, workId: string, open: () => void) {
  if (el) {
    const aspect = el.naturalWidth && el.naturalHeight ? el.naturalWidth / el.naturalHeight : 0;
    origin = { el, info: { workId, src: el.currentSrc || el.src, aspect } };
  } else origin = null;

  if (!el || !canMorph() || !el.getClientRects().length) {
    open();
    return;
  }
  el.style.viewTransitionName = MORPH_NAME;
  (document as ViewTransitionDoc).startViewTransition!(async () => {
    el.style.viewTransitionName = '';
    flushSync(open);
    await targetReady();
  });
}

/**
 * Close the viewer back into the painting it opened from (or `into`, e.g. after a deep link).
 * `close` may be a history Back, whose render lands a moment later, so this waits for it.
 */
export function morphClose(close: () => void, into?: HTMLElement | null) {
  const el = into ?? origin?.el;
  if (!el || !el.isConnected || !canMorph()) {
    close();
    return;
  }
  const transition = (document as ViewTransitionDoc).startViewTransition!(async () => {
    flushSync(close);
    // A history Back renders on the router's next update, a frame or two later.
    for (let i = 0; i < 20 && document.querySelector('[data-morph-target]'); i++) await tick();
    if (el.getClientRects().length) el.style.viewTransitionName = MORPH_NAME;
  });
  transition.finished.finally(() => (el.style.viewTransitionName = ''));
}

export interface UiAccent {
  color: string;
  shadow: string;
  hue: number;
  lightness: number;
  chroma: number;
}
const GOLDEN_ANGLE = 137.507764;
const SELECTOR =
  ".button, .panel, .panel-heading h2, .menu-title, .menu-title > span, .menu-title > small, .wordmark, .wordmark > small, .timer, .menu-rules h2, .room-code, .winner-name";

/** UI accents change per load; the fixed gameplay palette is never modified. */
export function createAccentSequence(seed: number): () => UiAccent {
  let index = 0;
  return () => {
    const step = index++;
    const hue = (((seed >>> 0) % 360) + step * GOLDEN_ANGLE) % 360;
    const variation = Math.imul((seed + step + 1) >>> 0, 2654435761) >>> 0;
    const lightness = (67 + (variation % 7)) / 100;
    const chroma = (18 + ((variation >>> 8) % 5)) / 100;
    return {
      hue,
      lightness,
      chroma,
      color: `oklch(${lightness} ${chroma} ${hue})`,
      shadow: `color-mix(in srgb, oklch(${lightness} ${chroma} ${hue}), black 38%)`,
    };
  };
}

export function createAccentSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

export function installUiAccents(
  root: HTMLElement,
  seed = createAccentSeed(),
): () => void {
  const next = createAccentSequence(seed);
  const decorated = new WeakSet<HTMLElement>();
  function decorate(element: Element) {
    const nodes = [
      ...(element.matches(SELECTOR) ? [element] : []),
      ...element.querySelectorAll(SELECTOR),
    ];
    for (const node of nodes) {
      if (!(node instanceof HTMLElement) || decorated.has(node)) continue;
      const accent = next();
      node.style.setProperty("--ui-accent", accent.color);
      node.style.setProperty("--ui-accent-shadow", accent.shadow);
      node.setAttribute("data-ui-accent", "");
      decorated.add(node);
    }
  }
  decorate(root);
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof Element) decorate(node);
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}

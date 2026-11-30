import { gsap } from 'gsap';

/** Browsers draw no frames of a hidden page (another tab or desktop), so a timer drives instead. */
const TICK_MS = 33;

interface Ticker {
  tick: () => void;
  lagSmoothing: (threshold: number, adjustedLag?: number) => void;
}

/** Animations, and with them the match and its sounds, go on while the page is hidden. */
export function animateWhenHidden(doc: Document, ticker: Ticker = gsap.ticker): void {
  let timer: ReturnType<typeof setInterval> | undefined;
  const apply = () => {
    clearInterval(timer);
    timer = undefined;
    if (doc.hidden) {
      // Timers of hidden pages may be slow; the animations must keep real time all the same.
      ticker.lagSmoothing(0);
      timer = setInterval(() => ticker.tick(), TICK_MS);
    } else {
      ticker.lagSmoothing(500, 33); // GSAP's default
    }
  };
  doc.addEventListener('visibilitychange', apply);
  apply();
}

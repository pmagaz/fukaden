import { useEffect, useState } from 'react';
import { sounds } from '../audio/sound.ts';

/** Long enough for a browser that allows sound right away to start it. */
const WAIT_MS = 400;

/**
 * Browsers allow sound only after a click or key press. This asks for one before the menu, so the
 * intro plays there; not shown when sound is off, unavailable or already allowed.
 */
export function StartOverlay() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (import.meta.env.MODE === 'e2e') return;
    const timer = setTimeout(() => setShown(sounds.blocked), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!shown) return null;
  return (
    <button
      type="button"
      className="start-overlay"
      data-sound="none"
      autoFocus
      onClick={() => setShown(false)}
    >
      Click to start
    </button>
  );
}

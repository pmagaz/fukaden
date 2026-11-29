import type { CSSProperties } from 'react';
import { fallingPetals, outline } from '../board/petals.ts';
import { COLORS, cssColor, mix } from '../board/theme.ts';
import { prefersReducedMotion } from '../settings/settings-store.ts';

const LAYERS = 6;
const PETALS = fallingPetals(24);

/**
 * Cherry petals falling behind a screen. Only CSS transforms move, so the browser's compositor does
 * the work; nothing is shown with reduced motion.
 */
export function FallingPetals() {
  if (prefersReducedMotion()) return null;
  return (
    <div className="petals" aria-hidden="true">
      {PETALS.map((f, i) => {
        const half = f.petal.size * 0.75;
        return (
          <div
            key={i}
            className="petals__fall"
            style={
              {
                left: `${f.left}%`,
                opacity: f.opacity,
                animationDuration: `${f.seconds}s`,
                animationDelay: `${f.delay}s`,
                '--drift': `${f.drift}vw`,
              } as CSSProperties
            }
          >
            <svg
              className="petals__petal"
              width={half * 2}
              height={half * 2}
              viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`}
              style={
                {
                  animationDuration: `${f.tumble}s`,
                  animationDelay: `${f.delay}s`,
                  '--sway': `${f.sway}px`,
                } as CSSProperties
              }
            >
              {Array.from({ length: LAYERS }, (_, k) => (
                <polygon
                  key={k}
                  points={outline(f.petal, 1 - (k / LAYERS) * 0.8).join(' ')}
                  fill={cssColor(mix(COLORS.petal, COLORS.petalLight, (k / LAYERS) * 0.75))}
                />
              ))}
            </svg>
          </div>
        );
      })}
    </div>
  );
}

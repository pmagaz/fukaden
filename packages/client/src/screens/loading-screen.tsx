import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { preloader as defaultPreloader, type Asset, type Preloader } from '../preload/preloader.ts';
import { FallingPetals } from './falling-petals.tsx';

/** How much of `assets` is loaded, 0 to 1; starts loading what is not yet. */
export function usePreload(assets: readonly Asset[], preloader = defaultPreloader): number {
  // Loading is started once per file, however often this runs.
  const keys = preloader.load(assets);
  return useSyncExternalStore(preloader.subscribe, () => preloader.progress(keys));
}

/** A paper bar that fills with ink. */
export function ProgressBar({ progress, label }: { progress: number; label: string }) {
  const percent = Math.floor(progress * 100);
  return (
    <div
      className="loading__bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span className="loading__fill" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function LoadingScreen({ title, progress }: { title: string; progress: number }) {
  return (
    <main className="menu classes loading" data-testid="loading-screen">
      <FallingPetals />
      <h1 className="classes__title">{title}</h1>
      <ProgressBar progress={progress} label={title} />
      <p className="overlay__hint">{Math.floor(progress * 100)}%</p>
    </main>
  );
}

/**
 * Shows a loading screen until `assets` are loaded, then `children`. Once through, it stays
 * through, even if more is asked for later.
 */
export function Preload({
  assets,
  title,
  children,
  preloader = defaultPreloader,
}: {
  assets: readonly Asset[];
  title: string;
  children: ReactNode;
  preloader?: Preloader;
}) {
  const progress = usePreload(assets, preloader);
  const [through, setThrough] = useState(false);
  if (!through && progress >= 1) setThrough(true);
  return through || progress >= 1 ? children : <LoadingScreen title={title} progress={progress} />;
}

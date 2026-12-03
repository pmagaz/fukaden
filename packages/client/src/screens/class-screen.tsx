import { CLASS_IDS, type BossId, type ClassId } from '@card-game/engine';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { bossFullName, bossOf, className } from '../game-data.ts';
import { preloader } from '../preload/preloader.ts';
import { classScreenAssets } from '../preload/screen-assets.ts';
import { settingsStore, type Settings } from '../settings/settings-store.ts';
import { BoardChoice, CardBackChoice, ClassPanels, TileChoices } from './class-choices.tsx';
import { FallingPetals } from './falling-petals.tsx';
import { PanelButton } from './panel-button.tsx';

interface Props {
  /** The opponent, in a challenge. */
  boss: BossId | null;
  /** `null` = classless practice with Jab. */
  onChoose: (cls: ClassId | null) => void;
  onBack: () => void;
}

const OPPONENTS = [
  { value: 'random', label: 'Random', band: null, bandType: 'spell' },
  ...CLASS_IDS.map((id) => ({ value: id, label: className(id) ?? id, band: id })),
] as const satisfies readonly {
  value: Settings['opponentClass'];
  label: string;
  band: ClassId | null;
  bandType?: 'spell';
}[];

/** Class selection before each single-player game (13-classes.md §11.7). */
export function ClassScreen({ boss, onChoose, onBack }: Props) {
  const rival = bossOf(boss);
  const opponentClass = useStore(settingsStore, (s) => s.opponentClass);

  // While the class is chosen; the cards follow once it is.
  useEffect(() => {
    preloader.load(classScreenAssets(boss));
  }, [boss]);

  return (
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">
        {rival ? `Choose your class against ${bossFullName(rival)}` : 'Choose your class'}
      </h1>
      {!rival && (
        <div className="classes__options">
          <TileChoices
            legend="Computer plays"
            name="opponent-class"
            choices={OPPONENTS}
            value={opponentClass}
            onChange={(id) => settingsStore.setState({ opponentClass: id })}
          />
        </div>
      )}
      <ClassPanels onChoose={onChoose} />
      <div className="classes__options">
        <BoardChoice />
        <CardBackChoice />
      </div>
      <div className="classes__footer">
        <PanelButton label="Back" onClick={onBack} />
        {!rival && <PanelButton label="Practice without a class" onClick={() => onChoose(null)} />}
      </div>
    </main>
  );
}

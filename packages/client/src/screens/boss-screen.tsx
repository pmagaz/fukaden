import type { BossId } from '@card-game/engine';
import { useState } from 'react';
import { loadBossRecords, totalRecord } from '../boss-records.ts';
import { gameData } from '../game-data.ts';
import { FallingPetals } from './falling-petals.tsx';
import { HeroPanel } from './hero-panel.tsx';
import { MenuButton } from './menu-button.tsx';

interface Props {
  onChoose: (boss: BossId) => void;
  onBack: () => void;
}

/** The boss to fight, easiest first (17-bosses.md §2). */
export function BossScreen({ onChoose, onBack }: Props) {
  const [records] = useState(() => loadBossRecords());
  const bosses = [...gameData.bosses].sort((a, b) => a.difficulty - b.difficulty);
  return (
    <main className="menu classes">
      <FallingPetals />
      <h1 className="classes__title">Choose your challenge</h1>
      <div className="classes__panels">
        {bosses.map((boss) => {
          const { wins, losses } = totalRecord(records, boss.id);
          return (
            <HeroPanel
              key={boss.id}
              id={boss.id}
              label={`Fight ${boss.name}`}
              name={boss.name}
              style={boss.style}
              description={boss.description}
              heroPower={boss.heroPower}
              onChoose={() => onChoose(boss.id)}
            >
              <span className="class-panel__title">{boss.title}</span>
              <span className="class-panel__facts">
                <span role="img" aria-label={`Difficulty ${boss.difficulty} of 3`}>
                  {'★'.repeat(boss.difficulty)}
                  {'☆'.repeat(3 - boss.difficulty)}
                </span>
                <span>{boss.health} Health</span>
                {wins + losses > 0 && (
                  <span>
                    {wins} won, {losses} lost
                  </span>
                )}
              </span>
            </HeroPanel>
          );
        })}
      </div>
      <div className="classes__footer">
        <MenuButton label="Back" onClick={onBack} top={{ cls: null, type: 'minion' }} />
      </div>
    </main>
  );
}

import type { ClassId } from '@card-game/engine';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import { BOARD_IDS, BOARDS } from '../boards.ts';
import { CARD_BACK_IDS, CARD_BACKS } from '../card-backs.ts';
import { gameData } from '../game-data.ts';
import { settingsStore } from '../settings/settings-store.ts';
import { cardBackStyle } from './card-back-style.ts';
import { HeroPanel } from './hero-panel.tsx';
import { PatternBand } from './pattern-band.tsx';

/** The three class panels; clicking one starts the game. */
export function ClassPanels({ onChoose }: { onChoose: (cls: ClassId) => void }) {
  return (
    <div className="classes__panels classes__panels--compact">
      {gameData.classes.map((c) => (
        <HeroPanel
          key={c.id}
          id={c.id}
          label={`Play ${c.name}`}
          name={c.name}
          style={c.style}
          description={c.description}
          heroPower={c.heroPower}
          onChoose={() => onChoose(c.id)}
        />
      ))}
    </div>
  );
}

export interface TileChoice<T extends string> {
  value: T;
  label: string;
  /** Class colours of the band on top of the tile; `null` = neutral. */
  band: ClassId | null;
  bandType?: 'minion' | 'spell';
}

/** A row of tiles to pick one from, in the look of the class screen. */
export function TileChoices<T extends string>({
  legend,
  name,
  choices,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  choices: readonly TileChoice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="menu__difficulty">
      <legend>{legend}</legend>
      {choices.map((c) => (
        <label key={c.value} className="menu__level">
          <input
            type="radio"
            data-sound="select"
            name={name}
            value={c.value}
            checked={value === c.value}
            onChange={() => onChange(c.value)}
          />
          <span className="menu__tile">
            <PatternBand
              top={{ cls: c.band, type: c.bandType ?? 'minion' }}
              width={140}
              height={22}
            />
            <span className="menu__label">{c.label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** A text field on a paper tile, for the class screen's option row. */
export function TileField({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="menu__difficulty">
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}

export function BoardChoice() {
  const board = useStore(settingsStore, (s) => s.board);
  return (
    <fieldset className="menu__difficulty">
      <legend>Board</legend>
      {BOARD_IDS.map((id) => (
        <label key={id} className="menu__level">
          <input
            type="radio"
            data-sound="select"
            name="board"
            value={id}
            checked={board === id}
            onChange={() => settingsStore.setState({ board: id })}
          />
          <span
            className="menu__tile menu__tile--board"
            style={{ backgroundImage: `url("${BOARDS[id].url}")` }}
          >
            <span className="menu__label">{BOARDS[id].name}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function CardBackChoice() {
  const cardBack = useStore(settingsStore, (s) => s.cardBack);
  return (
    <fieldset className="menu__difficulty">
      <legend>Card back</legend>
      {CARD_BACK_IDS.map((id) => (
        <label key={id} className="menu__level" title={CARD_BACKS[id].name}>
          <input
            type="radio"
            data-sound="select"
            name="card-back"
            value={id}
            aria-label={CARD_BACKS[id].name}
            checked={cardBack === id}
            onChange={() => settingsStore.setState({ cardBack: id })}
          />
          <span className="menu__tile menu__tile--card-back" style={cardBackStyle(id)} />
        </label>
      ))}
    </fieldset>
  );
}

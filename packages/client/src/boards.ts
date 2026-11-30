import forestUrl from '../../../assets/webp/boards/forest.webp?url';
import nightUrl from '../../../assets/webp/boards/night.webp?url';

// Must not import PixiJS: the screens use it before the board is loaded.

export const BOARD_IDS = ['forest', 'night'] as const;
export type BoardId = (typeof BOARD_IDS)[number];

export interface Board {
  name: string;
  /** Made by `pnpm images boards`. */
  url: string;
  /** Middle of the row of stones across the picture, in pixels of the original (`PICTURE`). */
  line: number;
}

export const BOARDS: Record<BoardId, Board> = {
  forest: { name: 'Forest', url: forestUrl, line: 747 },
  night: { name: 'Night', url: nightUrl, line: 754 },
};

import { BOSS_IDS, CLASS_IDS, type BossId, type ClassId } from '@card-game/engine';

/** Boss fights won and lost, by boss and class (17-bosses.md §8). */
export interface BossRecord {
  wins: number;
  losses: number;
}
export type BossRecords = Partial<Record<BossId, Partial<Record<ClassId, BossRecord>>>>;

const KEY = 'card-game.boss-records.v1';

/** Browser storage can be missing or throw; the records then simply do not persist. */
function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0;

export function loadBossRecords(storage: Storage | null = safeStorage()): BossRecords {
  const records: BossRecords = {};
  try {
    const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (!isObj(raw)) return records;
    for (const boss of BOSS_IDS) {
      const byClass = raw[boss];
      if (!isObj(byClass)) continue;
      for (const cls of CLASS_IDS) {
        const r = byClass[cls];
        if (!isObj(r)) continue;
        (records[boss] ??= {})[cls] = { wins: count(r['wins']), losses: count(r['losses']) };
      }
    }
  } catch {
    return {};
  }
  return records;
}

export function saveBossResult(
  boss: BossId,
  cls: ClassId,
  won: boolean,
  storage: Storage | null = safeStorage(),
): void {
  const records = loadBossRecords(storage);
  const r = ((records[boss] ??= {})[cls] ??= { wins: 0, losses: 0 });
  if (won) r.wins += 1;
  else r.losses += 1;
  try {
    storage?.setItem(KEY, JSON.stringify(records));
  } catch {
    // Storage full or blocked.
  }
}

/** All classes together. */
export function totalRecord(records: BossRecords, boss: BossId): BossRecord {
  const all = Object.values(records[boss] ?? {});
  return {
    wins: all.reduce((sum, r) => sum + r.wins, 0),
    losses: all.reduce((sum, r) => sum + r.losses, 0),
  };
}

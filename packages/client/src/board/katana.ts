/** The hero's katana: the draw, the stroke, the stillness after it, and the release, in seconds. */
export const KATANA = { draw: 0.24, stroke: 0.1, hold: 0.12, fade: 0.3 } as const;

/** Blood of a strike that does not kill, after the release. */
export const KATANA_BLOOD = 0.14;

/** How long a killed minion stays whole after the release (the number has to fade first). */
export const KATANA_WHOLE = 0.5;

/** Blood of a kill, after the minion starts to come apart. */
export const KATANA_KILL_BLOOD = 0.07;

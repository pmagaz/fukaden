# 06 — Computer opponent (AI)

Ship a greedy bot first; add Monte Carlo Tree Search (MCTS) later as "Hard". Every level runs in a Web Worker, calls the same rules engine, and only sees its own player view, so it can only make legal moves and cannot cheat.

## 1. Levels

| Level | Behaviour | Phase |
| --- | --- | --- |
| Random | Picks a uniformly random legal action; ends turn when only `EndTurn` is left or after a cap of actions | 2 (testing) |
| Easy | Greedy, but picks randomly among the top 3 actions and sometimes ends the turn early | 5 |
| Normal | Greedy (section 3) | 5 |
| Hard | MCTS with determinization (section 5) | Optional, after phase 6 |

## 2. Mulligan rule

Replace every card with cost ≥ 4. Keep everything else. (Easy: replace cost ≥ 5.)

## 3. Greedy turn algorithm

Repeat until it ends the turn:
1. **Lethal check:** if a sequence of legal actions available now can bring the enemy hero to 0 (direct damage + attacks that can reach the hero), play that sequence.
2. Get all legal actions except `EndTurn`.
3. For each action, apply it to a copy of the state (the engine is pure, so this is safe) and score the result (section 4).
4. Compare the best score with the score of the current state. If the best action improves the score, take it; otherwise end the turn.
5. Wait the "think delay" (0.5–1 s) before sending each action.

Rules:
- Simulate only the bot's own actions. Hidden opponent cards are not needed for this.
- Cap the number of actions per turn (e.g. 30) as a safety net.

## 4. Board score (starting weights, tune by bot games)

| Term | Weight |
| --- | --- |
| Own hero health | +1 per point |
| Enemy hero health | −1 per point |
| Own minions: attack + health | +1 per point |
| Enemy minions: attack + health | −1 per point |
| Own Guard minion | +2 each |
| Own Omamori | +2 each |
| Enemy Guard minion | −2 each (added in phase 5) |
| Enemy Omamori | −2 each (added in phase 5) |
| Stealth minion | +1, +0.1 per point of attack + health |
| Own hero has Stealth while enemy board attack ≥ own health ÷ 3 | +0.5 per point of threat |
| Own Trap / enemy Trap | +2 / −1 each |
| Attacking a character with a hidden Trap | −3 |
| Reloading minion | −0.25 per point of attack |
| Challenged minion | −0.4 per point of attack; half if its attack kills the challenger |
| Cards in own hand | +1 each |
| Enemy hero dead | +1000 |
| Own hero dead | −1000 |
| Enemy board can kill own hero next turn (visible attack ≥ own health) | −200 |

The visible threat leaves out challenged minions, includes the enemy class's hero power damage and is 0 while the own hero has Stealth. Hidden Traps are rebuilt as harmless placeholders: the bot knows that a Trap exists, never which one.

Keep weights in one config file so balance runs can tune them.

## 5. MCTS (Hard, optional)

- Determinization: fill the opponent's hidden hand and both decks with a plausible sample consistent with what is known, then search as if the game were fully known (PIMC). Repeat with several samples and combine results.
- Time budget per decision (e.g. 1–2 s in the worker).
- Playouts use the greedy policy or random actions.
- Reference: Hearthstone AI research uses MCTS variants such as PIMC and ISMCTS to deal with hidden information and randomness (see `sources.md`).

## 6. Worker protocol

| Message | Direction | Content |
| --- | --- | --- |
| `init` | client → worker | level, card data, hero powers, config |
| `chooseMulligan` | client → worker | player view |
| `mulliganChosen` | worker → client | uids to replace |
| `chooseAction` | client → worker | player view + legal actions |
| `actionChosen` | worker → client | one action |
| `error` | worker → client | message |

The worker must never receive the full game state.

## 7. Quality gates

- Greedy (Normal) beats Random in clearly more than half of 1,000 games, as first and as second player.
- No bot ever submits an illegal action (CI check).
- Average bot decision time stays under the think delay on a mid-range laptop.

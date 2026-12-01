import { rawCards } from '@card-game/cards';
import { expect, test, type Page } from '@playwright/test';
import { CENTER_X, handX, minionX, Y } from '../src/board/board-layout.ts';

const MINIONS = (rawCards as { id: string; type: string }[])
  .filter((c) => c.type === 'minion')
  .map((c) => c.id);

const SEED = Number(process.env['DRAG_SEED'] ?? 2);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'card-game.settings.v1',
      JSON.stringify({ speed: 4, difficulty: 'normal' }),
    );
  });
});

/** Waits for our turn with the input lock released. */
async function waitMyTurn(page: Page) {
  await page.waitForFunction(
    () => {
      const s = window.__cardGame?.store.getState();
      return (
        s?.animating === false &&
        s.shownView?.phase === 'playing' &&
        s.shownView.activePlayer === s.shownView.viewer
      );
    },
    null,
    { timeout: 30_000 },
  );
}

/** Converts design-area units (1920×1080) to page pixels. */
async function toPage(page: Page) {
  const box = await page.getByTestId('board-stage').boundingBox();
  if (!box) throw new Error('no board');
  const scale = Math.min(box.width / 1920, box.height / 1080);
  const ox = box.x + (box.width - 1920 * scale) / 2;
  const oy = box.y + (box.height - 1080 * scale) / 2;
  return (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale });
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + (to.x - from.x) * 0.3, from.y + (to.y - from.y) * 0.3, {
    steps: 5,
  });
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

test('drag a minion onto the board, then drag it into an attack', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`/?seed=${SEED}`);
  await page.getByRole('button', { name: 'Player vs Player' }).click();
  await page.getByRole('button', { name: 'Practice without a class' }).click();
  await page.getByRole('button', { name: /Keep and start/ }).click();
  await waitMyTurn(page);
  // Measure only once the lazily loaded board has its final size.
  const at = await toPage(page);

  // Find a turn where an untargeted minion is playable, ending turns until then.
  let played: number | null = null;
  for (let turn = 0; turn < 8 && played === null; turn++) {
    await waitMyTurn(page);
    const pick = await page.evaluate((minions) => {
      const s = window.__cardGame;
      if (!s) return null;
      const view = s.store.getState().shownView;
      if (!view) return null;
      const play = s
        .legalActions()
        .find(
          (a) =>
            a.type === 'PlayCard' &&
            a.target === undefined &&
            minions.includes(view.hand.find((h) => h.uid === a.uid)?.cardId ?? ''),
        );
      if (!play || play.type !== 'PlayCard') return null;
      return {
        uid: play.uid,
        index: view.hand.findIndex((h) => h.uid === play.uid),
        count: view.hand.length,
      };
    }, MINIONS);
    if (!pick) {
      await page.evaluate(() => window.__cardGame?.endTurn());
      continue;
    }
    await drag(
      page,
      at(handX(pick.index, pick.count), Y.playerHand - 30),
      at(CENTER_X, Y.playerBoard),
    );
    await page.waitForFunction(
      (uid) =>
        window.__cardGame?.store
          .getState()
          .view?.players.some((p) => p.board.some((m) => m.uid === uid)) ?? false,
      pick.uid,
      { timeout: 10_000 },
    );
    played = pick.uid;
  }
  expect(played).not.toBeNull();

  // Next own turn: drag from the minion to a legal attack target.
  await page.evaluate(() => window.__cardGame?.endTurn());
  await waitMyTurn(page);
  const plan = await page.evaluate((uid) => {
    const s = window.__cardGame;
    const view = s?.store.getState().shownView;
    if (!s || !view) return null;
    const me = view.players[view.viewer];
    const foe = view.players[1 - view.viewer];
    if (!me || !foe) return null;
    const attack = s.legalActions().find((a) => a.type === 'Attack' && a.attacker === uid);
    if (!attack || attack.type !== 'Attack') return null;
    return {
      from: { i: me.board.findIndex((m) => m.uid === uid), n: me.board.length },
      to:
        attack.defender === foe.hero.uid
          ? null
          : { i: foe.board.findIndex((m) => m.uid === attack.defender), n: foe.board.length },
      foeHealthBefore: foe.hero.health,
      defender: attack.defender,
    };
  }, played);
  test.skip(plan === null, 'minion died or cannot attack this turn');
  if (!plan) return;
  const target = plan.to
    ? at(minionX(plan.to.i, plan.to.n), Y.opponentBoard)
    : at(CENTER_X, Y.opponentHero);
  await drag(page, at(minionX(plan.from.i, plan.from.n), Y.playerBoard), target);
  await page.waitForFunction(
    (uid) => {
      const v = window.__cardGame?.store.getState().view;
      const m = v?.players[v.viewer]?.board.find((e) => e.uid === uid);
      return !m || m.attacksThisTurn > 0;
    },
    played,
    { timeout: 10_000 },
  );
  expect(errors).toEqual([]);
});

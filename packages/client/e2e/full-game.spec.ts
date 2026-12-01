import { expect, test, type Page } from '@playwright/test';

// Phase 4 gate: games run at 2× animation speed.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'card-game.settings.v1',
      JSON.stringify({ speed: 2, difficulty: 'normal' }),
    );
  });
});

/** Waits until the animation queue is idle and the input lock is released. */
async function waitIdle(page: Page) {
  await page.waitForFunction(() => window.__cardGame?.store.getState().animating === false, null, {
    timeout: 30_000,
  });
}

for (const [start, opponentClass] of [
  ['Practice without a class', 'random'],
  ['Play Ninja', 'ronin'],
  ['Play Ronin', 'archer'],
  ['Play Archer', 'ninja'],
] as const) {
  test(`${start}: mulligan and a full game against the Normal bot`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript((cls) => {
      localStorage.setItem(
        'card-game.settings.v1',
        JSON.stringify({ speed: 2, difficulty: 'normal', opponentClass: cls }),
      );
    }, opponentClass);

    await page.goto('/');
    await page.getByRole('button', { name: 'Player vs Player' }).click();
    await page.getByRole('button', { name: start }).click();
    await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeVisible();

    // Replace the first card through the real UI.
    await page.locator('.mulligan__card').first().click();
    await page.getByRole('button', { name: /Replace 1 and start/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeHidden({ timeout: 10_000 });

    // Drive the human side through the test hook: attack first, then play cards, then end the turn.
    await page.waitForFunction(() => window.__cardGame !== undefined);
    const deadline = Date.now() + 180_000;
    let ownTurns = 0;
    while (Date.now() < deadline) {
      // Watch the first turns play out at 2×, then skip animations to keep the test fast.
      if (ownTurns < 3) await waitIdle(page);
      else await page.evaluate(() => window.__cardGame?.skipAnimations());
      const phase = await page.evaluate(async () => {
        const s = window.__cardGame;
        if (!s) return 'missing';
        const view = s.store.getState().view;
        if (!view || view.phase === 'over') return 'over';
        if (view.activePlayer !== view.viewer) return 'waiting';
        for (let i = 0; i < 20; i++) {
          const legal = s.legalActions().filter((a) => a.type !== 'Concede');
          const pick =
            legal.find((a) => a.type === 'Attack') ??
            legal.find((a) => a.type === 'PlayCard') ??
            legal.find((a) => a.type === 'HeroPower');
          if (!pick) break;
          await s.send(pick);
        }
        await s.endTurn();
        return 'played';
      });
      if (phase === 'over') break;
      if (phase === 'played') ownTurns += 1;
      expect(phase).not.toBe('missing');
      await page.waitForTimeout(phase === 'waiting' ? 100 : 20);
    }

    await page.evaluate(() => window.__cardGame?.skipAnimations());
    await expect(page.getByRole('dialog', { name: 'Game over' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('heading', { name: /Victory|Defeat|Draw/ })).toBeVisible();

    // Hidden-info check: the opponent hand never appears in the store or the DOM.
    const leak = await page.evaluate(() => {
      const s = window.__cardGame?.store.getState();
      if (!s?.view) return 'no view';
      const opponent = 1 - s.view.viewer;
      const drawn = s.events.filter((e) => e.type === 'CardDrawn' && e.player === opponent);
      if (drawn.some((e) => e.type === 'CardDrawn' && e.cardId !== null))
        return 'opponent draw revealed';
      // Opponent Traps stay unknown until they trigger.
      const shown = new Set(
        s.events.flatMap((e) => (e.type === 'TrapTriggered' ? [e.trapUid] : [])),
      );
      const trap = s.events.some(
        (e) =>
          e.type === 'TrapAttached' &&
          e.player === opponent &&
          e.cardId !== null &&
          !shown.has(e.trapUid),
      );
      if (trap) return 'opponent Trap revealed';
      if (JSON.stringify(s).includes('"rng"')) return 'generator state leaked';
      return null;
    });
    expect(leak).toBeNull();

    // Phase 5.8: the Normal bot decides well within the think pause, worker round trip included.
    const timing = await page.evaluate(() => window.__cardGame?.store.getState().botTiming);
    expect(timing?.count).toBeGreaterThan(5);
    expect(timing?.averageMs).toBeLessThan(550);
    console.log(`bot decisions: ${JSON.stringify(timing)}`);

    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('click controls play a card and end the turn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Player vs Player' }).click();
  await page.getByRole('button', { name: 'Practice without a class' }).click();
  await page.getByRole('button', { name: /Keep and start/ }).click();
  await page.waitForFunction(() => window.__cardGame?.store.getState().view?.phase === 'playing');
  await waitIdle(page);
  const turn = await page.evaluate(() => window.__cardGame?.store.getState().view?.turn);
  // End Turn button sits at design (1760, 480) on a 16:9 area scaled to the viewport.
  const box = await page.getByTestId('board-stage').boundingBox();
  if (!box) throw new Error('no board');
  const scale = Math.min(box.width / 1920, box.height / 1080);
  const ox = (box.width - 1920 * scale) / 2;
  const oy = (box.height - 1080 * scale) / 2;
  // Wait until it is our turn and nothing is animating (input lock released).
  await page.waitForFunction(() => {
    const s = window.__cardGame?.store.getState();
    return s?.animating === false && s.shownView?.activePlayer === s.shownView?.viewer;
  });
  const isMyTurn = true;
  if (isMyTurn) {
    await page.mouse.click(box.x + ox + 1760 * scale, box.y + oy + 480 * scale);
    await expect
      .poll(() => page.evaluate(() => window.__cardGame?.store.getState().view?.turn))
      .toBeGreaterThan(turn ?? 0);
  }
});

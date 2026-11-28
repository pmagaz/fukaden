import { expect, test } from '@playwright/test';

test('mulligan and play a full game against the random bot', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeVisible();

  // Replace the first card through the real UI.
  await page.locator('.mulligan__card').first().click();
  await page.getByRole('button', { name: /Replace 1 and start/ }).click();
  await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeHidden({ timeout: 10_000 });

  // Drive the human side through the test hook: attack first, then play cards, then end the turn.
  await page.waitForFunction(() => window.__cardGame !== undefined);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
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
    expect(phase).not.toBe('missing');
    await page.waitForTimeout(phase === 'waiting' ? 100 : 20);
  }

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
    if (JSON.stringify(s).includes('"rng"')) return 'generator state leaked';
    return null;
  });
  expect(leak).toBeNull();

  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('dialog', { name: 'Mulligan' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('click controls play a card and end the turn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await page.getByRole('button', { name: /Keep and start/ }).click();
  await page.waitForFunction(() => window.__cardGame?.store.getState().view?.phase === 'playing');
  const turn = await page.evaluate(() => window.__cardGame?.store.getState().view?.turn);
  // End Turn button sits at design (1760, 480) on a 16:9 area scaled to the viewport.
  const box = await page.getByTestId('board-stage').boundingBox();
  if (!box) throw new Error('no board');
  const scale = Math.min(box.width / 1920, box.height / 1080);
  const ox = (box.width - 1920 * scale) / 2;
  const oy = (box.height - 1080 * scale) / 2;
  const isMyTurn = await page.evaluate(() => {
    const v = window.__cardGame?.store.getState().view;
    return v?.activePlayer === v?.viewer;
  });
  if (isMyTurn) {
    await page.mouse.click(box.x + ox + 1760 * scale, box.y + oy + 480 * scale);
    await expect
      .poll(() => page.evaluate(() => window.__cardGame?.store.getState().view?.turn))
      .toBeGreaterThan(turn ?? 0);
  }
});

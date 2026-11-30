import { expect, test } from '@playwright/test';
import { deckSpan } from '../src/board/board-layout.ts';

test('the cards played are listed, scroll and are shown large', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?seed=3');
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await page.getByRole('button', { name: 'Practice without a class' }).click();
  await page.getByRole('button', { name: /Keep and start/ }).click();
  const log = page.getByRole('complementary', { name: 'Cards played' });
  const cards = log.getByRole('listitem');

  await expect
    .poll(
      async () => {
        await page.evaluate(async () => {
          const s = window.__cardGame;
          const view = s?.store.getState().view;
          if (!s || view?.phase !== 'playing' || view.activePlayer !== view.viewer) return;
          s.skipAnimations();
          const play = s.legalActions().find((a) => a.type === 'PlayCard');
          if (play) await s.send(play);
          else await s.endTurn();
        });
        return cards.count();
      },
      { timeout: 60_000 },
    )
    .toBeGreaterThan(8);
  await page.waitForFunction(() => {
    const s = window.__cardGame?.store.getState();
    return s?.animating === false && s.view?.activePlayer === s.view?.viewer;
  });

  // The newest card is at the top.
  const seqs = await cards.evaluateAll((all) => all.map((c) => Number(c.dataset['seq'])));
  expect(seqs).toEqual([...seqs].sort((a, b) => b - a));

  // As high as the two decks together, with room for five cards.
  const unit = Math.min(1280 / 1920, 720 / 1080);
  const rivalDeck = await page.evaluate(
    () => window.__cardGame?.store.getState().shownView?.players[1].deckCount ?? 0,
  );
  const span = deckSpan(rivalDeck);
  const panel = await log.boundingBox();
  expect(panel?.y).toBeCloseTo(360 + (span.top - 540) * unit, 0);
  expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBeCloseTo(360 + (span.bottom - 540) * unit, 0);
  const visible = () =>
    cards.evaluateAll(
      (all) =>
        all.filter((c) => {
          const box = c.parentElement?.getBoundingClientRect();
          const r = c.getBoundingClientRect();
          return box && r.bottom > box.top && r.top < box.bottom;
        }).length,
    );
  expect(await visible()).toBe(5);

  const large = page.locator('.card-log__large');
  await cards.first().hover();
  await expect(large.locator('img')).toBeVisible();
  const first = await large.locator('img').boundingBox();
  // The list scrolls under a resting mouse: the large card is the one that is there now.
  await page.mouse.wheel(0, 5000);
  const list = log.getByRole('list');
  await expect.poll(() => list.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const under = document.querySelector('.card-log__card:hover img')?.getAttribute('src');
        return (
          !!under && under === document.querySelector('.card-log__large img')?.getAttribute('src')
        );
      }),
    )
    .toBe(true);
  await expect.poll(visible).toBe(5);
  // It stays beside the list, inside the window.
  const now = await large.locator('img').boundingBox();
  expect(now?.x).toBe(first?.x);
  expect(now?.y).toBeGreaterThanOrEqual(0);

  if (process.env['SHOT']) await page.screenshot({ path: process.env['SHOT'] });
  await page.mouse.move(640, 10);
  await expect(large).toBeHidden();

  await log.getByRole('button', { name: 'Hide cards played' }).click();
  await expect(cards).toHaveCount(0);
  if (process.env['SHOT']) await page.screenshot({ path: `${process.env['SHOT']}.hidden.png` });
  await log.getByRole('button', { name: 'Show cards played' }).click();
  await expect(cards).toHaveCount(seqs.length);
});

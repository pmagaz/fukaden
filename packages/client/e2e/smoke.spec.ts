import { expect, test } from '@playwright/test';

test('main menu opens the game canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Card Game' })).toBeVisible();

  await page.getByRole('button', { name: 'Player vs Player' }).click();
  await page.getByRole('button', { name: 'Practice without a class' }).click();

  const canvas = page.getByTestId('board-stage').locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  const viewport = page.viewportSize();
  expect(box?.width).toBe(viewport?.width);
  expect(box?.height).toBe(viewport?.height);
});

test('portrait phones are asked to rotate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('Rotate your device to landscape to play.')).toBeVisible();
});

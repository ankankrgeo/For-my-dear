import { expect, test, type Page } from '@playwright/test';

const FIRST_TITLE = 'My favorite frame of us';
const SECOND_TITLE = 'In the Darkness among the light... Only Us';

async function openFirstMemory(page: Page) {
  await page.locator('#memories').scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  await page.locator('.memory__open').first().click();
  await expect(page.locator('.lightbox')).toBeVisible();
  await expect(page.locator('.lightbox__title')).toHaveText(FIRST_TITLE);
}

test.describe('2026 photo memories', () => {
  test('nineteen mixed-ratio photos keep their frames and open in a navigable lightbox', async ({ page }, testInfo) => {
    await page.goto('/?preview=true');
    await page.locator('#memories').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);

    // All 19 memories are wired with photos; authored plates remain underneath as fallback.
    await expect(page.locator('.memory')).toHaveCount(19);
    await expect(page.locator('.memory .artwork__photo')).toHaveCount(19);
    await expect(page.locator('.memory .artwork.is-plate')).toHaveCount(0);
    await expect(page.locator('.memory .plate')).toHaveCount(19);

    const ratios = await page.locator('.memory .artwork').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return (r.width / r.height).toFixed(2);
      }),
    );
    expect(new Set(ratios).size).toBeGreaterThanOrEqual(4);

    await openFirstMemory(page);
    await expect(page.locator('.lightbox__counter')).toContainText('01');
    await expect(page.locator('.lightbox__counter')).toContainText('19');

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.lightbox__title')).toHaveText(SECOND_TITLE);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.lightbox__title')).toHaveText(FIRST_TITLE);

    await page.keyboard.press('Escape');
    await expect(page.locator('.lightbox')).toHaveCount(0);
    const focusClass = await page.evaluate(() => document.activeElement?.className ?? '');
    expect(focusClass).toContain('memory__open');

    if (testInfo.project.name === 'desktop') {
      // Desktop edge buttons still work for pointer users.
      await page.locator('.memory__open').first().click();
      await expect(page.locator('.lightbox')).toBeVisible();
      await page.locator('.lightbox__nav--next').click();
      await expect(page.locator('.lightbox__title')).toHaveText(SECOND_TITLE);
      await page.locator('.lightbox__nav--prev').click();
      await expect(page.locator('.lightbox__title')).toHaveText(FIRST_TITLE);
    }
  });

  test('touch swipe moves between memories by one and closes with focus restored', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Touch gesture evidence runs on the mobile project.');
    await page.goto('/?preview=true');
    await openFirstMemory(page);

    // Synthesized touch through Chromium CDP: horizontal swipe left → next memory.
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: 420 }] });
    for (let i = 1; i <= 6; i += 1) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 330 - i * 38, y: 422 }] });
      await page.waitForTimeout(16);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('.lightbox__title')).toHaveText(SECOND_TITLE);

    // Swipe right returns to the first memory; a tiny vertical drag must not navigate.
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 70, y: 420 }] });
    for (let i = 1; i <= 6; i += 1) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 70 + i * 38, y: 418 }] });
      await page.waitForTimeout(16);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('.lightbox__title')).toHaveText(FIRST_TITLE);

    await page.locator('.lightbox__close').click();
    await expect(page.locator('.lightbox')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.className ?? '')).toContain('memory__open');
  });
});

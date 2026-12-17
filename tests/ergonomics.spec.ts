import { expect, test } from '@playwright/test';

test.describe('Mobile ergonomics and reduced motion', () => {
  test('contents sheet opens from the corner, closes on Escape, and navigates with focus', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'The contents sheet replaces desktop navigation on phones.');
    await page.goto('/?preview=true');
    const trigger = page.locator('.menu-trigger');
    await expect(trigger).toBeVisible();

    await trigger.click();
    const sheet = page.locator('.contents-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('link')).toHaveCount(4);
    await expect(page.locator('#site-shell')).toHaveAttribute('inert', '');
    // Focus lands inside the sheet (close button).
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).toBe('Close contents');

    await page.keyboard.press('Escape');
    await expect(page.locator('.contents-sheet')).toHaveCount(0);
    await expect(page.locator('#site-shell')).not.toHaveAttribute('inert', '');
    expect(await page.evaluate(() => document.activeElement?.className ?? '')).toContain('menu-trigger');

    await trigger.click();
    await expect(sheet).toBeVisible();
    await sheet.locator('a').nth(1).click();
    await expect(page.locator('.contents-sheet')).toHaveCount(0);
    await expect
      .poll(async () => page.locator('#voice-notes').evaluate((el) => el.getBoundingClientRect().top))
      .toBeLessThan(130);
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id ?? '')).toBe('voice-notes');
  });

  test('reduced motion keeps every state functional with static ambience and fades only', async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Reduced-motion path runs once.');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto('/?preview=true');
    await page.waitForTimeout(400);

    // Scroll reveals never hide content under reduced motion.
    await expect(page.locator('[data-reveal].is-pending')).toHaveCount(0);
    await page.evaluate(async () => {
      const max = document.documentElement.scrollHeight;
      for (let y = 0; y < max; y += 600) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    expect(await page.locator('[data-reveal]').evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity === '0').length)).toBe(0);

    // Lightbox uses a fade, not a travelling entrance.
    await page.locator('#memories').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.locator('.memory__open').first().click();
    await expect(page.locator('.lightbox')).toBeVisible();
    const lbAnimation = await page.locator('.lightbox').evaluate((el) => {
      const cs = getComputedStyle(el);
      return `${cs.animationName} ${cs.animationDuration}`;
    });
    expect(lbAnimation).toBe('lightbox-fade 0.16s');
    await page.locator('.lightbox__close').click();
    await expect(page.locator('.lightbox')).toHaveCount(0);

    // Letter opens quickly via fade and remains readable.
    await page.locator('#letter').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.locator('.envelope-trigger').click();
    await expect(page.locator('.letter')).toBeVisible();
    const letterAnimation = await page.locator('.letter').evaluate((el) => getComputedStyle(el).animationName);
    expect(letterAnimation).toBe('letter-fade');
    await expect(page.locator('.letter__para')).toHaveCount(7);

    // The audio controls still work fully without motion.
    await page.locator('#voice-notes').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const card = page.locator('.voice-card').first();
    await card.locator('.voice-card__play').click();
    await expect(card.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Pause voice note/);
    await expect(card.locator('.voice-card__sample')).toHaveText(/Sample tone/i);
    const ringAnimation = await card.locator('.voice-card__play').evaluate((el) => getComputedStyle(el, '::after').animationName);
    expect(ringAnimation).toBe('none');
    await card.locator('.voice-card__toggle').click();
    await expect(card.locator('.voice-card__toggle')).toHaveAttribute('aria-expanded', 'true');
    await card.locator('.voice-card__play').click();
    await context.close();
  });
});

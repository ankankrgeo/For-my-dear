import { expect, test } from '@playwright/test';

test.describe('Sealed letter and 2027 wish', () => {
  test('breaks the wax seal into a typeset letter and tucks it back', async ({ page }) => {
    await page.goto('/?preview=true');
    await page.locator('#letter').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);

    const trigger = page.locator('.envelope-trigger');
    await expect(trigger).toBeVisible();
    await trigger.click();

    const letter = page.locator('.letter');
    await expect(letter).toBeVisible();
    await expect(letter.locator('.letter__salutation')).toHaveText('My dearest Rinky,');
    await expect(letter.locator('.letter__para')).toHaveCount(7);
    await expect(letter.locator('.letter__signature')).toHaveText('Anku');
    await expect(letter.locator('.letter__postscript')).toContainText('P.S. The chai was not too sweet');

    // Typography contract: Petrona body, unhurried leading, CSS measure locked to 62ch.
    const metrics = await letter.locator('.letter__body').evaluate((el) => {
      const cs = getComputedStyle(el);
      const probe = document.createElement('span');
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};font-style:${cs.fontStyle};letter-spacing:${cs.letterSpacing};`;
      probe.textContent = '0'.repeat(62);
      el.appendChild(probe);
      const ch62 = probe.getBoundingClientRect().width;
      probe.remove();
      return {
        family: cs.fontFamily,
        leading: Number.parseFloat(cs.lineHeight) / Number.parseFloat(cs.fontSize),
        maxWidthPx: Number.parseFloat(cs.maxWidth),
        ch62,
        fontSize: Number.parseFloat(cs.fontSize),
        width: el.getBoundingClientRect().width,
      };
    });
    expect(metrics.family).toContain('Petrona');
    expect(metrics.leading).toBeGreaterThanOrEqual(1.8);
    expect(Math.abs(metrics.maxWidthPx - metrics.ch62)).toBeLessThanOrEqual(3);
    expect(metrics.width).toBeGreaterThan(280);
    expect(metrics.fontSize).toBeGreaterThanOrEqual(18);

    // "Tuck the letter back into its envelope" returns focus to the envelope.
    await letter.locator('.letter__tuck').click();
    await expect(page.locator('.letter')).toHaveCount(0);
    await expect(page.locator('.envelope-trigger')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.className ?? '')).toContain('envelope-trigger');
  });

  test('seals a wish locally, survives reload, can be rewritten and torn up', async ({ page }) => {
    const wishText = 'More slow dinners, fewer missed calls, and one very good surprise in 2027.';
    const editedText = 'A gentler year, with more ordinary Tuesdays and fewer missed trains.';

    await page.goto('/?preview=true');
    await page.locator('#wish').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);

    const input = page.getByLabel('Your wish for 2027');
    const submit = page.locator('.wish-card__submit');
    await expect(submit).toBeDisabled();
    await input.fill(wishText);
    await expect(submit).toBeEnabled();
    await submit.click();

    const sealed = page.locator('.wish-card__sealed');
    await expect(sealed).toBeVisible();
    await expect(sealed.locator('.wish-card__wish')).toHaveText(wishText);
    await expect(page.locator('.wish [role="status"]')).toHaveText(/Sealed\. Your wish will be here/);

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rinky-2027-wish-v1') ?? 'null'));
    expect(stored?.text).toBe(wishText);
    expect(typeof stored?.sealedAt).toBe('string');

    // Persistence across a full reload.
    await page.reload();
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeVisible();
    await page.locator('#wish').scrollIntoViewIfNeeded();
    await expect(page.locator('.wish-card__sealed .wish-card__wish')).toHaveText(wishText);

    // Rewrite → edit → seal again.
    await page.getByRole('button', { name: 'Rewrite this wish' }).click();
    const editInput = page.getByLabel('Your wish for 2027');
    await expect(editInput).toHaveValue(wishText);
    await editInput.fill(editedText);
    await page.locator('.wish-card__submit').click();
    await expect(page.locator('.wish-card__sealed .wish-card__wish')).toHaveText(editedText);
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('rinky-2027-wish-v1') ?? 'null')))?.text).toBe(editedText);

    // Tear it up straight from the sealed state → empty composer, storage cleared.
    await page.getByRole('button', { name: 'Tear it up' }).click();
    await expect(page.getByLabel('Your wish for 2027')).toHaveValue('');
    await expect(page.locator('.wish-card__submit')).toBeDisabled();
    expect(await page.evaluate(() => localStorage.getItem('rinky-2027-wish-v1'))).toBeNull();
    await expect(page.locator('.wish [role="status"]')).toHaveText(/Wish torn up/);
  });

  test('blocked localStorage is handled honestly instead of silently failing', async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Run the storage simulation once.');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Storage blocked in test', 'SecurityError');
        },
      });
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/?preview=true');
    await page.locator('#wish').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await expect(page.locator('#wish-help')).toContainText('blocking local saving');

    await page.getByLabel('Your wish for 2027').fill('A gentle year, even if this browser forgets it.');
    await page.locator('.wish-card__submit').click();
    await expect(page.locator('.wish-card__sealed')).toBeVisible();
    await expect(page.locator('.wish-card__top--sealed')).toContainText('Kept for this visit only');
    await expect(page.locator('.wish [role="status"]')).toContainText('blocking local saving');
    expect(pageErrors).toEqual([]);
    await context.close();
  });
});

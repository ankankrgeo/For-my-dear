import { expect, test } from '@playwright/test';

test.describe('Midnight threshold and preview states', () => {
  test('sealed threshold leads with a memory, title and live ledger', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.locator('.hero--threshold')).toBeVisible();
    await expect(page.locator('#threshold-title')).toContainText('Happy');
    await expect(page.locator('#threshold-title')).toContainText('Rinky.');
    await expect(page.locator('.countdown__cell')).toHaveCount(4);
    await expect(page.locator('.feature-plate')).toBeVisible();
    await expect(page.locator('.countdown__value').first()).toHaveText(/^\d{2}$/);

    // The sealed cover must not mount the keepsake chapters below it.
    await expect(page.locator('.voice-card')).toHaveCount(0);
    await expect(page.locator('.envelope-trigger')).toHaveCount(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    if (testInfo.project.name === 'mobile') {
      // On a 390x844 phone the whole countdown ledger and note sit above the fold.
      const noteBottom = await page.locator('.countdown__note').evaluate((el) => el.getBoundingClientRect().bottom);
      const viewportHeight = page.viewportSize()?.height ?? 844;
      expect(noteBottom).toBeLessThanOrEqual(viewportHeight + 1);
    } else {
      await expect(page.locator('.site-nav')).toBeHidden();
    }
  });

  test('preview query opens 2027 directly; the corner toggle flips both ways and syncs the URL', async ({ page }) => {
    await page.goto('/?preview=true');
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeVisible();
    await expect(page.locator('.hero__cta')).toBeVisible();
    await expect(page.locator('.memory')).toHaveCount(16);

    const toggle = page.locator('.site-header .preview-toggle');
    await toggle.click();
    await expect(page.locator('.hero--threshold')).toBeVisible();
    await expect(page).not.toHaveURL(/preview=true/);
    await expect(toggle).toHaveAttribute('aria-label', /Preview sealed/);

    await toggle.click();
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeVisible();
    await expect(page).toHaveURL(/preview=true/);
    await expect(toggle).toHaveAttribute('aria-label', /Preview opened/);
  });

  test('midnight releases automatically, then forced-locked past-midnight can replay the release', async ({ page }) => {
    const start = new Date(2026, 11, 31, 23, 59, 54, 300);
    await page.clock.install({ time: start });
    await page.goto('/');
    await page.clock.pauseAt(new Date(start.getTime() + 700));
    await page.clock.runFor(0);

    // 23:59:55 → countdown is live, positive and ticking.
    await page.clock.runFor(400);
    await expect(page.locator('.countdown__value')).toHaveCount(4);
    await expect(page.locator('.countdown__value').last()).not.toHaveText('00');
    await expect(page.locator('.hero--threshold')).toBeVisible();

    // Cross midnight: the curtain holds “It’s midnight, Rinky.” with the keepsake underneath.
    await page.clock.runFor(4800);
    const curtain = page.locator('.midnight-curtain');
    await expect(curtain).toBeVisible();
    await expect(curtain).toContainText('It’s midnight,');
    await expect(curtain).toContainText('Rinky.');
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeAttached();
    await expect(page.locator('#site-shell')).toHaveAttribute('inert', '');

    // Hold, then lift like a turned page, then finish.
    await page.clock.runFor(1250);
    await expect(curtain).toHaveClass(/is-lifting/);
    await page.clock.runFor(1500);
    await expect(page.locator('.midnight-curtain')).toHaveCount(0);
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeVisible();
    await expect(page.locator('#site-shell')).not.toHaveAttribute('inert', '');
    await expect(page).not.toHaveURL(/preview=true/);

    // Preview-lock after midnight: zeros, honest copy, and a CTA that replays the release.
    await page.locator('.site-header .preview-toggle').click();
    await expect(page.locator('.hero--threshold')).toBeVisible();
    await expect(page.locator('.countdown__value')).toHaveText(['00', '00', '00', '00']);
    await expect(page.locator('.countdown__past')).toBeVisible();
    await expect(page.locator('.countdown__open')).toHaveText('Open the keepsake');

    await page.locator('.countdown__open').click();
    await page.clock.runFor(500);
    await expect(page.locator('.midnight-curtain')).toBeVisible();
    await page.clock.runFor(3200);
    await expect(page.locator('.midnight-curtain')).toHaveCount(0);
    await expect(page.locator('.hero:not(.hero--threshold)')).toBeVisible();
  });
});

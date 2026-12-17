import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

test.describe('Accessibility and responsive ergonomics', () => {
  test('axe reports no WCAG A/AA or best-practice violations in key states', async ({ page }) => {
    await page.goto('/?preview=true');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    const base = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(base.violations).toEqual([]);

    await page.locator('#memories').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.locator('.memory__open').first().click();
    await expect(page.locator('.lightbox')).toBeVisible();
    await page.waitForTimeout(350);
    const lightbox = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(lightbox.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.lightbox')).toHaveCount(0);
  });

  test('phone viewports 375–430 keep the primary action visible, targets ≥44px, and zero horizontal overflow', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Viewport matrix runs once.');

    for (const [width, height] of [
      [375, 812],
      [390, 844],
      [430, 932],
    ] as const) {
      await page.setViewportSize({ width, height });

      // Sealed cover: title, memory print, ledger visible above the fold.
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const sealed = await page.evaluate(() => {
        const title = document.querySelector('#threshold-title')?.getBoundingClientRect();
        const ledger = document.querySelector('.countdown__ledger')?.getBoundingClientRect();
        const note = document.querySelector('.countdown__note')?.getBoundingClientRect();
        const plate = document.querySelector('.feature-plate')?.getBoundingClientRect();
        return { titleTop: title?.top ?? 9999, ledgerBottom: ledger?.bottom ?? 9999, noteBottom: note?.bottom ?? 9999, plateWidth: plate?.width ?? 0 };
      });
      expect(sealed.titleTop).toBeGreaterThan(0);
      expect(sealed.ledgerBottom).toBeLessThanOrEqual(height);
      expect(sealed.noteBottom).toBeLessThanOrEqual(height + 1);
      expect(sealed.plateWidth).toBeGreaterThan(180);

      // Opened cover: primary “Begin…” CTA fully inside the first viewport.
      await page.goto('/?preview=true');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const opened = await page.evaluate(() => {
        const cta = document.querySelector('.hero__cta')?.getBoundingClientRect();
        const plate = document.querySelector('.feature-plate')?.getBoundingClientRect();
        return { ctaTop: cta?.top ?? 9999, ctaBottom: cta?.bottom ?? 9999, ctaHeight: cta?.height ?? 0, plateTop: plate?.top ?? 9999 };
      });
      expect(opened.ctaTop).toBeGreaterThan(0);
      expect(opened.ctaBottom).toBeLessThanOrEqual(height);
      expect(opened.ctaHeight).toBeGreaterThanOrEqual(44);
      expect(opened.plateTop).toBeLessThan(opened.ctaTop);

      if (width === 390) {
        // Every rendered, enabled control is at least 44×44.
        const undersized = await page.evaluate(() => {
          const selectors = 'a[href], button:not([disabled]), [role="slider"], textarea';
          return [...document.querySelectorAll<HTMLElement>(selectors)]
            .filter((el) => !el.closest('[inert]'))
            .filter((el) => {
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
            })
            .map((el) => {
              const r = el.getBoundingClientRect();
              return { cls: String(el.className).slice(0, 36), w: Math.round(r.width), h: Math.round(r.height) };
            })
            .filter((x) => x.w < 44 || x.h < 44);
        });
        expect(undersized).toEqual([]);
      }
    }
  });

  test('an overlong unbroken wish wraps without breaking the paper card', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Long-content wrap check runs on the phone project.');
    await page.goto('/?preview=true');
    await page.locator('#wish').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const wall = 'W'.repeat(90);
    await page.getByLabel('Your wish for 2027').fill(wall);
    await page.locator('.wish-card__submit').click();
    await expect(page.locator('.wish-card__sealed')).toBeVisible();
    const overflow = await page.evaluate(() => {
      const card = document.querySelector('.wish-card') as HTMLElement;
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        card: card.scrollWidth - card.clientWidth,
      };
    });
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.card).toBeLessThanOrEqual(1);
  });
});

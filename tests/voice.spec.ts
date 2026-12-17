import { expect, test, type Page } from '@playwright/test';

const numericValue = async (page: Page, selector: string): Promise<number> => {
  const raw = await page.locator(selector).getAttribute('aria-valuenow');
  return Number.parseFloat(raw ?? '0');
};

test.describe('Bespoke voice notes player', () => {
  test('plays the sample fallback, enforces one active note, and exposes every control', async ({ page }, testInfo) => {
    await page.goto('/?preview=true');
    await page.locator('#voice-notes').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);

    const cards = page.locator('.voice-card');
    const card1 = cards.nth(0);
    const card2 = cards.nth(1);
    await expect(cards).toHaveCount(3);

    // Nothing plays or autoplays before a direct tap/click.
    await expect(card1.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Play voice note/);
    await expect(card1.locator('.voice-card__sample')).toHaveCount(0);

    await card1.locator('.voice-card__play').click();
    await expect(card1.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Pause voice note/);
    await expect(card1.locator('.voice-card__sample')).toHaveText(/Sample tone/i);
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(1) .waveform'), { timeout: 6_000 }).toBeGreaterThan(0.5);
    await expect(card1).toHaveClass(/is-playing/);

    // Starting a second note pauses the first automatically.
    await card2.locator('.voice-card__play').click();
    await expect(card2.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Pause voice note/);
    await expect(card1.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Play voice note/);
    await expect(card1).not.toHaveClass(/is-playing/);
    await expect(card1.locator('.voice-card__sample')).toHaveCount(0);
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform'), { timeout: 6_000 }).toBeGreaterThan(0.4);

    // Speed toggle is shared and subtle: 1× → 1.25×.
    const speed2 = card2.locator('.player-tool--speed');
    await expect(speed2).toHaveText('1×');
    await speed2.click();
    await expect(speed2).toHaveText('1.25×');
    await expect(card1.locator('.player-tool--speed')).toHaveText('1.25×');
    await speed2.click();
    await expect(speed2).toHaveText('1×');

    // ±10 second seek, audible or silent, always moves the slider.
    const wave2 = card2.locator('.waveform');
    const beforeSkip = await numericValue(page, '.voice-card:nth-child(2) .waveform');
    await card2.locator('.player-tool').nth(1).click();
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeGreaterThanOrEqual(beforeSkip + 9);
    await card2.locator('.player-tool').nth(0).click();
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeLessThan(beforeSkip + 4);

    // Keyboard scrubbing: Home → 0, PageUp → +10 s.
    await wave2.focus();
    await page.keyboard.press('Home');
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeLessThanOrEqual(1.5);
    await page.keyboard.press('PageUp');
    await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeGreaterThanOrEqual(10);

    // Pointer / touch scrubbing to roughly 65% of the 108 s sample (≈ 70 s).
    const box = await wave2.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const y = box.y + box.height / 2;
      if (testInfo.project.name === 'mobile') {
        const client = await page.context().newCDPSession(page);
        const x1 = box.x + box.width * 0.15;
        const x2 = box.x + box.width * 0.65;
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y }] });
        for (let i = 1; i <= 8; i += 1) {
          await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * i) / 8, y }] });
          await page.waitForTimeout(16);
        }
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(box.x + box.width * 0.15, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.65, y, { steps: 8 });
        await page.mouse.up();
      }
      await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeGreaterThan(62);
      await expect.poll(() => numericValue(page, '.voice-card:nth-child(2) .waveform')).toBeLessThan(95);
    }

    // Pause keeps the position and flips the accessible label back.
    await card2.locator('.voice-card__play').click();
    await expect(card2.locator('.voice-card__play')).toHaveAttribute('aria-label', /^Play voice note/);
    const pausedAt = await card2.locator('.voice-card__elapsed').innerText();
    await page.waitForTimeout(500);
    await expect(card2.locator('.voice-card__elapsed')).toHaveText(pausedAt);

    // Expandable transcript.
    const toggle = card2.locator('.voice-card__toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toContainText('Hide the note');
    const transcriptBox = await card2.locator('.voice-card__transcript').boundingBox();
    expect(transcriptBox?.height ?? 0).toBeGreaterThan(120);
    await expect(card2.locator('.voice-card__transcript p')).toHaveCount(3);
  });
});

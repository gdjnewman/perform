import { test, expect, chromium, devices, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function onboard(page: Page, name = 'Alex') {
  await page.goto('/');
  await page.getByTestId('onb-name').fill(name);
  await page.getByTestId('onb-start').click();
  await expect(page.getByText(`, ${name}`)).toBeVisible();
}
const noHScroll = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
};
async function startA(page: Page) {
  await page.goto('/#/training');
  await page.getByTestId('start-template-A').click();
  await expect(page.getByTestId('exercise').first()).toBeVisible();
}
async function logSet(page: Page, exIdx: number, setIdx: number, w: string, r: string, rir = '2') {
  const row = page.getByTestId('exercise').nth(exIdx).getByTestId('set-row').nth(setIdx);
  await row.getByLabel('Weight').fill(w);
  await row.getByLabel('Reps').fill(r);
  await row.getByLabel('RIR').fill(rir);
  await row.getByRole('checkbox').click();
}

test('onboarding, navigation and no horizontal scrolling on every screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await onboard(page);
  for (const r of ['home', 'training', 'mobility', 'progress', 'profile', 'history', 'library', 'knee', 'body', 'zone2', 'schedule', 'achievements', 'template/A', 'amrap-edit/amrap-mon', 'routine/rehab-full']) {
    await page.goto(`/#/${r}`);
    await page.waitForTimeout(250);
    await noHScroll(page);
  }
  for (const t of ['Strength', 'Conditioning', 'Body', 'Knee']) {
    await page.goto('/#/progress');
    await page.getByRole('tab', { name: t }).click();
    await noHScroll(page);
  }
  await page.goto('/#/home');
  await page.getByRole('button', { name: 'Training', exact: true }).click();
  await expect(page.locator('h1', { hasText: 'Training' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('strength workout: log sets, rest timer, persistence across reload, PB, summary, history edit', async ({ page }) => {
  await page.clock.install();
  await onboard(page);
  await startA(page);
  await expect(page.getByTestId('exercise')).toHaveCount(5);
  await logSet(page, 0, 0, '60', '10');
  // rest timer starts automatically (RDL rest = 2:00)
  await expect(page.getByTestId('rest')).toContainText('2:00');
  await page.clock.fastForward('00:30');
  await expect(page.getByTestId('rest')).toContainText('1:30');
  // phone locked for 2 minutes: timestamp-based timer shows overtime
  await page.clock.fastForward('02:00');
  await expect(page.getByTestId('rest')).toContainText('Rest done');
  await page.getByTestId('skip-rest').click();
  await expect(page.getByTestId('rest')).toHaveCount(0);
  await expect(page.getByTestId('pct')).toHaveText('7%');

  // unfinished workout survives reload & can be resumed from Home
  await page.reload();
  await page.goto('/#/home');
  await page.getByTestId('continue-workout').click();
  const row0 = page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(0);
  await expect(row0.getByLabel('Weight')).toHaveValue('60');
  await expect(row0.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(1).getByRole('checkbox')).toHaveAttribute('aria-checked', 'false');

  // dumbbell lateral raise — check per-dumbbell label
  await expect(page.getByTestId('exercise').nth(4)).toContainText('kg per DB');
  for (let s = 1; s < 3; s++) await logSet(page, 0, s, '60', '10');
  await page.getByTestId('finish').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByText('Workout complete')).toBeVisible();
  await expect(page.getByTestId('offer-amrap')).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  // second session: prefilled from last time, NOT marked done; suggestion offered
  await startA(page);
  const r2 = page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(0);
  await expect(r2.getByLabel('Weight')).toHaveValue('60');
  await expect(r2.getByLabel('Reps')).toHaveValue('10');
  await expect(r2.getByRole('checkbox')).toHaveAttribute('aria-checked', 'false');
  const sug = page.getByTestId('exercise').nth(0).getByTestId('suggestion');
  await expect(sug).toContainText('62.5 kg');
  await sug.getByRole('button', { name: 'Use 62.5 kg' }).click();
  await expect(r2.getByLabel('Weight')).toHaveValue('62.5');
  // PB on heavier set
  await r2.getByRole('checkbox').click();
  await expect(page.getByText(/New PB · Romanian deadlift/)).toBeVisible();

  // history: search & edit the FIRST workout without touching the second
  await page.goto('/#/history');
  await expect(page.getByTestId('history-item')).toHaveCount(2);
  await page.getByTestId('history-search').fill('romanian');
  await expect(page.getByTestId('history-item')).toHaveCount(2);
  await page.getByTestId('history-item').nth(1).click();
  await expect(page.locator('.stat', { hasText: 'Sets' })).toContainText('3');
  await page.getByTestId('edit-workout').click();
  await page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(2).getByLabel('Reps').fill('9');
  await page.waitForTimeout(300);
  await page.goto('/#/history');
  await page.getByTestId('history-item').nth(1).click();
  await expect(page.locator('table.data').first()).toContainText('60×9');
  await page.goto('/#/history');
  await page.getByTestId('history-item').nth(0).click();
  await expect(page.locator('table.data').first()).toContainText('62.5×10');
});

test('exercise substitution: one session vs permanent, history unaffected', async ({ page }) => {
  await onboard(page);
  await startA(page);
  await page.getByTestId('exercise').nth(0).getByTestId('swap').click();
  await expect(page.getByText('Alternatives for Romanian deadlift')).toBeVisible();
  await page.getByRole('button', { name: /Trap-bar deadlift/ }).first().click();
  await page.getByTestId('swap-once').click();
  await expect(page.getByTestId('exercise').nth(0)).toContainText('Trap-bar deadlift');
  await expect(page.getByTestId('exercise').nth(0)).toContainText('Substitute');
  await page.goto('/#/training');
  await expect(page.locator('.card', { hasText: 'RDL · quads' })).toContainText('Romanian deadlift');

  await page.goto('/#/home');
  await page.getByTestId('continue-workout').click();
  await page.getByTestId('exercise').nth(3).getByTestId('swap').click();
  await page.getByRole('button', { name: /^Goblet squat\b/ }).first().click();
  await page.getByTestId('swap-permanent').click();
  await page.goto('/#/training');
  const a = page.locator('.card', { hasText: 'RDL · quads' });
  await expect(a).toContainText('Goblet squat');
  await expect(a).not.toContainText('Goblet squat to box');
});

test('AMRAP: countdown, rounds/partials, pause, survives backgrounding and reload, result + PB', async ({ page }) => {
  await page.clock.install();
  await onboard(page);
  await page.goto('/#/training');
  await page.getByRole('button', { name: /Start 15-min AMRAP/ }).first().click();
  await page.getByTestId('amrap-start').click();
  await expect(page.getByTestId('amrap-clock')).toHaveText('15:00');
  await expect(page.getByTestId('amrap-current')).toHaveText('Stationary bike');
  for (let i = 0; i < 6; i++) await page.getByTestId('amrap-done').click();
  await expect(page.getByTestId('amrap-rounds')).toContainText('1');
  await expect(page.getByTestId('amrap-rounds')).toContainText('+ 2/4');
  await expect(page.getByTestId('amrap-current')).toHaveText('Push-up');
  // screen locked: no timers fire, wall clock jumps 3 minutes
  await page.clock.setSystemTime(Date.now() + 0);
  await page.clock.fastForward('03:00');
  await expect(page.getByTestId('amrap-clock')).toHaveText('12:00');
  await page.getByTestId('amrap-pause').click();
  await page.clock.fastForward('05:00');
  await expect(page.getByTestId('amrap-clock')).toHaveText('12:00');
  await page.reload();
  await expect(page.getByTestId('amrap-clock')).toHaveText('12:00');
  await expect(page.getByTestId('amrap-rounds')).toContainText('+ 2/4');
  await page.getByTestId('amrap-pause').click();
  await page.clock.fastForward('12:05');
  await expect(page.getByTestId('amrap-score')).toHaveText('1 + 2');
  await page.getByTestId('amrap-save').click();
  await expect(page).toHaveURL(/#\/home/);
  await page.goto('/#/progress');
  await page.getByRole('tab', { name: 'Conditioning' }).click();
  await expect(page.getByText('Best: 1 + 2')).toBeVisible();
});

test('knee check-in with red flag, morning prompt and dashboard', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: 'Knee check-in' }).click();
  const left = page.locator('.card', { hasText: 'Left knee' }).first();
  await left.getByRole('radiogroup', { name: 'Left knee pain' }).getByRole('radio', { name: '3' }).click();
  await left.getByRole('switch', { name: 'Left knee Locking' }).click();
  await page.getByTestId('knee-save').click();
  const dlg = page.getByRole('dialog').getByTestId('red-flag');
  await expect(dlg).toContainText('locking');
  await expect(dlg).toContainText('seek assessment');
  await page.getByRole('button', { name: 'Understood' }).click();
  await expect(page.getByTestId('red-flag')).toBeVisible(); // persists on Home
  await page.goto('/#/knee');
  await expect(page.getByText('L pain 3')).toBeVisible();
});

test('mobility: checklist, guided mode, skip, finish, streak', async ({ page }) => {
  await page.clock.install();
  await onboard(page);
  await page.goto('/#/mobility');
  await page.getByTestId('start-rehab-full').click();
  await expect(page.getByText('0/18 complete')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Done Short-foot arch activation' }).click();
  await page.getByRole('checkbox', { name: 'Done Toe yoga' }).click();
  await expect(page.getByText('2/18 complete')).toBeVisible();
  await page.getByRole('tab', { name: 'Guided' }).click();
  await expect(page.locator('.amrap-now')).toContainText('Knee-to-wall');
  await page.getByTestId('guided-done').click();
  await expect(page.locator('.amrap-now')).toContainText('Quad isometric');
  await page.getByRole('button', { name: 'Start hold' }).click();
  await page.clock.fastForward('00:06');
  await expect(page.locator('.amrap-now')).toContainText('Rep 2/10');
  await page.getByRole('tab', { name: 'Checklist' }).click();
  const unchecked = page.getByRole('checkbox', { checked: false });
  while ((await unchecked.count()) > 0) await unchecked.first().click();
  await page.getByTestId('mob-finish').click();
  await expect(page.getByText('Knee check-in', { exact: true }).first()).toBeVisible();
  await page.goto('/#/mobility');
  await expect(page.locator('.stat', { hasText: 'Day streak' })).toContainText('1');
  await expect(page.locator('.stat', { hasText: 'Rehab adherence' })).toContainText('100%');
});

test('zone 2, body metrics, readiness', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/zone2');
  await page.getByTestId('cardio-save').click();
  await page.goto('/#/training');
  await expect(page.getByText('30 / 60 min this week')).toBeVisible();
  await page.goto('/#/body');
  await page.getByRole('textbox', { name: /Body weight/ }).fill('92.4');
  await page.getByTestId('body-save').click();
  await page.goto('/#/home');
  await expect(page.getByText('92.4 kg')).toBeVisible();
  await page.getByRole('button', { name: 'Check in' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Readiness today')).toBeVisible();
});

test('backup, erase, restore round-trip via the UI', async ({ page }) => {
  await onboard(page, 'Backup');
  await startA(page);
  await logSet(page, 0, 0, '77', '8');
  await page.getByTestId('finish').click();
  await page.getByTestId('confirm-ok').click();
  await page.goto('/#/profile');
  const dl = page.waitForEvent('download');
  await page.getByTestId('backup').click();
  const file = join(mkdtempSync(join(tmpdir(), 'pf-')), 'b.json');
  await (await dl).saveAs(file);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect(json.app).toBe('PERFORM');
  expect(json.tables.workouts).toHaveLength(1);

  await page.getByRole('button', { name: 'Erase all data' }).click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('onb-name')).toBeVisible();
  await page.getByTestId('onb-name').fill('Temp');
  await page.getByTestId('onb-start').click();
  await page.goto('/#/history');
  await expect(page.getByTestId('history-item')).toHaveCount(0);
  await page.goto('/#/profile');
  await page.getByTestId('restore').setInputFiles(file);
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByText('Restored 1 workouts')).toBeVisible();
  await page.goto('/#/history');
  await expect(page.getByTestId('history-item')).toHaveCount(1);
  await page.goto('/#/home');
  await expect(page.getByText(', Backup')).toBeVisible();
});

test('PWA: manifest, icons, service worker, works offline with data', async ({ page, context }) => {
  await onboard(page);
  await startA(page);
  await logSet(page, 0, 0, '50', '10');
  const m = await (await page.request.get('/manifest.webmanifest')).json();
  expect(m.name).toBe('PERFORM');
  expect(m.display).toBe('standalone');
  expect(m.icons.some((i: { sizes: string; purpose: string }) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
  expect(m.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
  for (const i of m.icons) expect((await page.request.get('/' + i.src)).status()).toBe(200);
  expect((await page.request.get('/icons/apple-touch-icon.png')).status()).toBe(200);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.goto('/#/home');
  await expect(page.getByTestId('continue-workout')).toBeVisible();
  await page.getByTestId('continue-workout').click();
  await expect(page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(0).getByLabel('Weight')).toHaveValue('50');
  await context.setOffline(false);
});

test('data persists after the browser is fully closed and relaunched (restart simulation)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pf-profile-'));
  const opts = { ...devices['Pixel 7'], baseURL: 'http://localhost:4173', ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}) };
  let ctx = await chromium.launchPersistentContext(dir, opts);
  let page = ctx.pages()[0] ?? (await ctx.newPage());
  await onboard(page, 'Restart');
  await startA(page);
  await logSet(page, 0, 0, '64', '9');
  await page.waitForTimeout(300);
  await ctx.close();
  ctx = await chromium.launchPersistentContext(dir, opts);
  page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto('/');
  await expect(page.getByText(', Restart')).toBeVisible();
  await page.getByTestId('continue-workout').click();
  await expect(page.getByTestId('exercise').nth(0).getByTestId('set-row').nth(0).getByLabel('Weight')).toHaveValue('64');
  await ctx.close();
});

test('light theme and readable layout at small phone width', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone SE'] });
  const page = await ctx.newPage();
  await onboard(page);
  await page.goto('/#/profile');
  await page.getByRole('tab', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  for (const r of ['home', 'training', 'progress']) {
    await page.goto(`/#/${r}`);
    await noHScroll(page);
  }
  await startA(page);
  await noHScroll(page);
  await ctx.close();
});

test('touch scrolling works with a finger swipe (onboarding, home, workout)', async ({ page, context }) => {
  const swipe = async () => {
    const cdp = await context.newCDPSession(page);
    const tp = (y: number) => [{ x: 200, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(600) });
    for (let y = 590; y >= 150; y -= 20) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(y) });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    return page.evaluate(() => scrollY);
  };
  await page.goto('/');
  await expect(page.getByTestId('onb-start')).toBeInViewport();
  expect(await swipe()).toBeGreaterThan(100);
  await page.getByTestId('onb-name').fill('Alex');
  await page.getByTestId('onb-start').click();
  await expect(page.getByText(', Alex')).toBeVisible();
  expect(await swipe()).toBeGreaterThan(100);
  await startA(page);
  expect(await swipe()).toBeGreaterThan(100);
});

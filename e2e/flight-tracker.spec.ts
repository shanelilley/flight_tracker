import { expect, test, type Page } from '@playwright/test';

const locationField = (page: Page) => page.getByRole('combobox', { name: 'Location' });
const applyButton = (page: Page) => page.getByRole('button', { name: 'Apply', exact: true });
const welcome = (page: Page) => page.getByRole('heading', { name: 'Flight Tracker' });
const airborne = (page: Page) => page.locator('span', { hasText: /^\d+ airborne$/ });

async function airborneCount(page: Page): Promise<number> {
  return Number.parseInt(await airborne(page).innerText(), 10);
}

async function searchAndApply(page: Page, query: string, place: string): Promise<void> {
  await locationField(page).fill(query);
  await page
    .getByRole('option', { name: new RegExp(place) })
    .first()
    .click();
  await applyButton(page).click();
  await expect(welcome(page)).toBeHidden();
  await expect(locationField(page)).toHaveValue(place);
}

let pageErrors: string[];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto('/');
});

test.afterEach(() => {
  expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

test('welcome screen invites a search', async ({ page }) => {
  await expect(page).toHaveTitle(/Flight Tracker/);
  await expect(welcome(page)).toBeVisible();
  await expect(locationField(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sydney Airport' })).toBeVisible();
});

test('applying an address shows the live traffic around it', async ({ page }) => {
  await searchAndApply(page, 'opera', 'Sydney Opera House');
  await expect(page.getByRole('application', { name: 'Live flight map' })).toBeVisible();
  // The simulated fleet is 220 aircraft: the whole list must arrive and stay responsive.
  await expect.poll(() => airborneCount(page)).toBeGreaterThanOrEqual(200);
  await page.getByPlaceholder(/Filter by callsign/).fill('police');
  await expect(page.getByRole('button', { name: /POL31/ })).toBeVisible();
});

test('GPS coordinates are accepted as a location', async ({ page }) => {
  await locationField(page).fill('-33.8688, 151.2093');
  await expect(page.getByRole('option', { name: /GPS coordinates/ })).toBeVisible();
  await applyButton(page).click();
  await expect(welcome(page)).toBeHidden();
  await expect.poll(() => airborneCount(page)).toBeGreaterThan(0);
});

test('selecting an aircraft opens its full details', async ({ page }) => {
  await searchAndApply(page, 'opera', 'Sydney Opera House');
  await page.getByPlaceholder(/Filter by callsign/).fill('QFA421');
  await page.getByRole('button', { name: /QFA421/ }).click();

  const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: 'QFA421' }) });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('VH-VXA', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('B738', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText(/SYD/).first()).toBeVisible();

  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toBeHidden();
});

test('previously used locations can be picked from the dropdown', async ({ page }) => {
  await searchAndApply(page, 'eiffel', 'Eiffel Tower');
  await searchAndApply(page, 'times', 'Times Square');

  await locationField(page).click();
  await expect(page.getByText('Pinned & recent')).toBeVisible();
  await page
    .getByRole('option', { name: /Eiffel Tower/ })
    .first()
    .getByRole('button')
    .first()
    .click();
  await expect(locationField(page)).toHaveValue('Eiffel Tower');

  // The chosen location is remembered across reloads.
  await page.reload();
  await expect(welcome(page)).toBeHidden();
  await expect(locationField(page)).toHaveValue('Eiffel Tower');
});

test('light and dark themes switch and persist', async ({ page }) => {
  const html = page.locator('html');
  const before = await html.getAttribute('data-theme');
  const after = before === 'dark' ? 'light' : 'dark';
  await page.getByRole('button', { name: /Switch to (light|dark) theme/ }).click();
  await expect(html).toHaveAttribute('data-theme', after);
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', after);
});

test('settings expose refresh controls and close with Escape', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Settings' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText('Refresh live positions every')).toBeVisible();
  await expect(drawer.getByText('Refresh aircraft details & routes after')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('the MH370 easter egg opens a memorial and closes back to the globe', async ({ page }) => {
  await locationField(page).fill('easter egg MH370');
  const memorial = page.getByRole('complementary', { name: 'MH370 memorial' });
  await expect(memorial).toBeVisible();
  await expect(welcome(page)).toBeHidden();
  await expect(memorial.getByRole('heading', { name: 'MH370' })).toBeVisible();
  await expect(memorial.getByRole('link', { name: /Wikipedia/ }).first()).toHaveAttribute(
    'href',
    /wikipedia\.org/,
  );
  await page.getByRole('button', { name: 'Replay the flight' }).click();
  await expect(page.getByRole('button', { name: 'Pause replay' })).toBeVisible();
  await page.getByRole('button', { name: 'Close memorial' }).click();
  await expect(memorial).toBeHidden();
  await expect(welcome(page)).toBeVisible();
});

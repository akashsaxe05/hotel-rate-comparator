import { expect, test } from '@playwright/test';

test('search from the form, observe recovery and distinguish an empty list from an outage', async ({ page }) => {
  await page.goto('/');
  const scenario = page.getByLabel('Test scenario');
  const search = page.getByRole('button', { name: 'Compare rates' });
  await page.getByPlaceholder('Where to?').fill('Jaipur');
  await scenario.selectOption('retry-a');
  await search.click();
  await expect(page.getByRole('button', { name: 'Cancel search' })).toBeVisible();
  await expect(page.getByText('Best available rate · Supplier A')).toBeVisible();
  await expect(page.getByText(/3 attempts/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Courtyard, Jaipur' })).toBeVisible();
  await expect(page.getByText(/Workflow ID · hotel-/)).toBeVisible();

  await scenario.selectOption('both-empty');
  await search.click();
  await expect(page.getByRole('alert')).toHaveText('No hotels found');
  await scenario.selectOption('both-fail');
  await search.click();
  await expect(page.getByRole('alert')).toContainText('Could not get hotel rates');
});

test('a phone-sized screen supports cancellation and a fresh search without stale results', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const scenario = page.getByLabel('Test scenario');
  const goa = page.getByRole('button', { name: 'Search Goa' });
  await scenario.selectOption('cancel');
  const sent = page.waitForRequest(request => request.url().endsWith('/api/search-hotels'));
  await goa.click();
  await sent;
  await page.getByRole('button', { name: 'Cancel search' }).click();
  await expect(page.getByText(/Search cancelled/)).toBeVisible();
  await scenario.selectOption('b-cheaper');
  await goa.click();
  await expect(page.getByText('Best available rate · Supplier B')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Fern House, Goa' })).toBeVisible();
  expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(375);
});

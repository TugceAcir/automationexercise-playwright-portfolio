import AxeBuilder from '@axe-core/playwright';
import type { Result } from 'axe-core';
import { errors, type Locator, type Page, type TestInfo } from '@playwright/test';
import type { AccessibilityStateAttachment } from '../../scripts/accessibility-report-model';
import { test, expect } from '../../fixtures/pages.fixture';
import { products } from '../../test-data/products';
import { createTestUser } from '../../test-data/user.factory';
import { addProductsAndOpenCart, deleteAccountIfPresent, registerCustomer } from '../support/test-actions';
import { accessibilityBaseline } from './accessibility-baseline';
import { compareRuleIds } from './baseline-policy';
import { measureControlContrast } from './control-contrast';

const wcag21LevelAAndAA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

function formatViolation(state: string, violation: Result): string {
  const nodes = violation.nodes.map((node) => node.target.join(' ')).join(', ');
  return [
    `[${state}] ${violation.id} (${violation.impact ?? 'impact unknown'})`,
    violation.description,
    `Affected nodes: ${nodes}`,
    `Help: ${violation.helpUrl}`
  ].join('\n');
}

async function expectNoAccessibilityRegression(
  state: keyof typeof accessibilityBaseline,
  findings: ReadonlyMap<string, string>,
  testInfo: TestInfo
): Promise<void> {
  const currentRuleIds = [...findings.keys()].sort();
  const comparison = compareRuleIds(currentRuleIds, accessibilityBaseline[state]);

  console.log(`[a11y fingerprint] ${state}: ${currentRuleIds.join(', ') || 'none'}`);

  const tags = testInfo.tags;
  const caseId = tags.find((tag) => /^@A11Y\d{3}$/i.test(tag))?.slice(1).toUpperCase() ?? 'A11Y-UNKNOWN';
  const stateAttachment: AccessibilityStateAttachment = {
    caseId,
    title: testInfo.title.replace(/@\w+/g, '').replace(/\s+/g, ' ').trim(),
    tags,
    state,
    currentRuleIds,
    newRuleIds: comparison.newRuleIds,
    removedRuleIds: comparison.removedRuleIds
  };
  await testInfo.attach('accessibility-state', {
    body: JSON.stringify(stateAttachment),
    contentType: 'application/json'
  });

  if (comparison.removedRuleIds.length > 0) {
    console.warn(`[a11y baseline] ${state}: resolved rule IDs (review baseline, run remains passing): ${comparison.removedRuleIds.join(', ')}`);
  }

  expect(
    comparison.newRuleIds,
    comparison.newRuleIds.map((ruleId) => findings.get(ruleId)).join('\n\n')
  ).toEqual([]);
}

async function scan(state: keyof typeof accessibilityBaseline, page: Page, testInfo: TestInfo): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(wcag21LevelAAndAA).analyze();
  await testInfo.attach(`axe-${state}.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: 'application/json'
  });
  await expectNoAccessibilityRegression(
    state,
    new Map(results.violations.map((violation) => [violation.id, formatViolation(state, violation)])),
    testInfo
  );
}

async function reachesVisibility(locator: Locator, state: 'visible' | 'hidden'): Promise<boolean> {
  try {
    await locator.waitFor({ state, timeout: 2_000 });
    return true;
  } catch (error) {
    if (error instanceof errors.TimeoutError) return false;
    throw error;
  }
}

test.describe('WCAG 2.1 A/AA accessibility baseline', () => {
  test('@A11Y001 @accessibility @wcag21aa @regression home page', async ({ page, homePage }, testInfo) => {
    await homePage.open();
    await homePage.expectLoaded();
    await scan('home', page, testInfo);
  });

  test('@A11Y002 @accessibility @wcag21aa @regression product listing search results', async ({ page, productsPage }, testInfo) => {
    await productsPage.open();
    await productsPage.searchFor(products.blueTop.name);
    await productsPage.expectSearchResultsFor(products.blueTop.name);
    await scan('product-listing', page, testInfo);
  });

  test('@A11Y003 @accessibility @wcag21aa @regression product detail page', async ({ page, productDetailPage }, testInfo) => {
    await productDetailPage.open(products.blueTop.id);
    await scan('product-detail', page, testInfo);
  });

  test('@A11Y004 @accessibility @wcag21aa @regression cart containing a product', async ({ page, cartPage }, testInfo) => {
    await addProductsAndOpenCart(page, [products.blueTop.id]);
    await cartPage.expectCartPage();
    await cartPage.expectProduct(products.blueTop.name);
    await scan('cart', page, testInfo);
  });

  test('@A11Y005 @accessibility @wcag21aa @regression authenticated checkout with a seeded cart', async ({ page, cartPage, checkoutPage }, testInfo) => {
    const user = createTestUser('a11y-checkout');

    try {
      await registerCustomer(page, user);
      await addProductsAndOpenCart(page, [products.blueTop.id]);
      await cartPage.proceedToCheckout();
      await checkoutPage.expectAddressAndOrderReview();
      await scan('checkout', page, testInfo);
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@A11Y006 @accessibility @wcag21aa @regression Search button boundary contrasts with its background', async ({ productsPage }, testInfo) => {
    await productsPage.open();
    const contrast = await measureControlContrast(productsPage.searchButton);
    const findings = new Map<string, string>();

    await testInfo.attach('search-button-contrast.json', { body: JSON.stringify(contrast), contentType: 'application/json' });
    if (Math.max(contrast.fill, contrast.border) < 3) {
      findings.set('search-button-boundary-contrast', `Search button fill ${contrast.fill.toFixed(2)}:1 and border ${contrast.border.toFixed(2)}:1 fall below 3:1.`);
    }
    await expectNoAccessibilityRegression('search-button', findings, testInfo);
  });

  test('@A11Y007 @accessibility @wcag21aa @regression guest checkout dialog keyboard behavior', async ({ page, cartPage }, testInfo) => {
    await addProductsAndOpenCart(page, [products.blueTop.id]);
    await cartPage.openGuestCheckoutPrompt();

    const dialog = cartPage.guestCheckoutDialog;
    const focusedElement = page.locator(':focus');
    const entered = await reachesVisibility(dialog.and(focusedElement).or(dialog.locator(':focus')), 'visible');
    await page.keyboard.press('Escape');
    const escaped = await reachesVisibility(dialog, 'hidden');
    if (!escaped) {
      // Check focus restoration independently through the dialog's available close control.
      await dialog.getByRole('button', { name: 'Continue On Cart' }).click();
      await expect(dialog).toBeHidden();
    }
    const restored = await reachesVisibility(cartPage.checkoutButton.and(focusedElement), 'visible');

    const findings = new Map<string, string>();
    if (!entered) findings.set('checkout-dialog-focus-entry', 'Focus did not move into the open checkout dialog.');
    if (!escaped) findings.set('checkout-dialog-escape', 'Escape did not close the checkout dialog.');
    if (!restored) findings.set('checkout-dialog-focus-return', 'Focus did not return to Proceed To Checkout after dismissal.');

    await testInfo.attach('checkout-dialog-keyboard.json', {
      body: JSON.stringify({ entered, escaped, restored }),
      contentType: 'application/json'
    });
    await expectNoAccessibilityRegression('guest-checkout-dialog', findings, testInfo);
  });
});

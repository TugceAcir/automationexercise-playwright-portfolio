import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { actAndConfirmDemoRequest, actAndExpectHealthyNavigation, becomesVisible, expectHealthyDemoPage, gotoDemoPage } from './app-navigation';

export class CartPage extends BasePage {
  readonly checkoutButton: Locator;
  readonly guestCheckoutDialog: Locator;

  constructor(page: Page) {
    super(page);
    this.checkoutButton = page.locator('.check_out').filter({ hasText: 'Proceed To Checkout' });
    this.guestCheckoutDialog = page.locator('#checkoutModal');
  }

  async expectCartPage(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded', { timeout: 5_000 }).catch(() => undefined);
    await expectHealthyDemoPage(this.page);
    await expect(this.page.locator('#cart_info')).toBeVisible();
  }

  async expectProduct(productName: string): Promise<void> {
    await expect(this.page.locator('#cart_info').getByText(productName)).toBeVisible();
  }

  async expectProductQuantity(productName: string, quantity: string): Promise<void> {
    const row = this.page.locator('#cart_info tr').filter({ hasText: productName });
    await expect(row.locator('.cart_quantity')).toHaveText(quantity);
  }

  async expectEmpty(): Promise<void> {
    await expect(this.page.locator('#empty_cart')).toContainText(/Cart is empty/i);
    await expect(this.page.locator('#cart_info tr[id^="product-"]')).toHaveCount(0);
  }

  async expectCheckoutUnavailable(): Promise<void> {
    await expect(this.page.locator('.check_out')).toHaveCount(0);
  }

  async expectProductPricing(productName: string, price: string, quantity: number): Promise<void> {
    const row = this.page.locator('#cart_info tr').filter({ hasText: productName });

    await expect(row.locator('.cart_price')).toContainText(price);
    await expect(row.locator('.cart_quantity')).toHaveText(String(quantity));
    await expect(row.locator('.cart_total')).toContainText(expectedTotal([{ price, quantity }]));
  }

  async expectOrderTotal(items: readonly PricedQuantity[]): Promise<void> {
    const totalRow = this.page.locator('#cart_info').getByRole('row').filter({
      has: this.page.getByText('Total Amount', { exact: true })
    });
    await expect(totalRow.locator('.cart_total_price')).toHaveText(expectedTotal(items));
  }

  async removeProduct(productName: string): Promise<void> {
    const row = this.page.locator('#cart_info tr').filter({ hasText: productName });
    const removeButton = row.locator('a.cart_quantity_delete');

    await expect(removeButton).toBeVisible();
    await expect(async () => {
      await removeButton.click();
      await expect(row).toHaveCount(0, { timeout: 3_000 });
    }).toPass({ timeout: 15_000 });
  }

  async proceedToCheckout(): Promise<void> {
    const checkoutPageHeading = this.page.getByRole('heading', { name: 'Address Details' });

    await actAndExpectHealthyNavigation(this.page, {
      act: async () => {
        await expect(this.checkoutButton).toBeVisible();
        await this.expectCartModalScriptReady();
        await actAndConfirmDemoRequest(this.page, {
          act: async () => this.checkoutButton.click(),
          requestMatches: (request) => new URL(request.url()).pathname === '/checkout',
          operationName: 'Proceeding to checkout',
          // Proceeding navigates to /checkout, so a missed or unanswered request must not
          // replay the click against a page that has already moved on.
          isCommitted: async () => /\/checkout/.test(this.page.url()) && (await becomesVisible(checkoutPageHeading, 2_000))
        });
      },
      expectReady: async () => {
        await expect(this.page).toHaveURL(/\/checkout/);
        await expect(checkoutPageHeading).toBeVisible();
      },
      recover: async () => {
        await gotoDemoPage(this.page, '/view_cart');
      }
    });
  }

  async openGuestCheckoutPrompt(): Promise<void> {
    const dialog = this.guestCheckoutDialog;
    await expectHealthyDemoPage(this.page);
    await expect(this.checkoutButton).toBeVisible();
    await this.expectCartModalScriptReady();

    // WebKit can miss the first opening click. This prompt writes nothing, so re-click only while it is hidden.
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await this.checkoutButton.click();
      }
      await expect(dialog).toBeVisible({ timeout: 5_000 });
      await expect(dialog.getByText(/Register \/ Login account to proceed on checkout/i)).toBeVisible({ timeout: 5_000 });
      await expect(dialog.getByRole('link', { name: 'Register / Login' })).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 20_000 });
  }

  async continueToLoginFromGuestCheckout(): Promise<void> {
    await this.openGuestCheckoutPrompt();
    await this.guestCheckoutDialog.getByRole('link', { name: 'Register / Login' }).click();
    await expectHealthyDemoPage(this.page);
    await expect(this.page).toHaveURL(/\/login/);
  }
}

type PricedQuantity = { price: string; quantity: number };

function expectedTotal(items: readonly PricedQuantity[]): string {
  let total = 0;
  for (const { price, quantity } of items) {
    const amount = /^Rs\.\s+(\d+(?:\.\d+)?)$/.exec(price)?.[1];
    if (amount === undefined) {
      throw new Error(`Cannot calculate cart total from price: ${price}`);
    }
    total += Number(amount) * quantity;
  }
  return `Rs. ${total}`;
}

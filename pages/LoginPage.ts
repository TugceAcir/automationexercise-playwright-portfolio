import { expect, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { DEMO_POST_SUBMIT_TIMEOUT, actAndConfirmDemoRequest, actAndExpectHealthyNavigation, becomesVisible, expectHealthyDemoPage, gotoDemoPage, isTransientDemoPageError } from './app-navigation';
import { UNCERTAIN_ACCOUNT_CREATION_ERROR } from '../shared/demo-site-classification';
import type { TestUser } from '../test-data/user.factory';

export type AccountPresence = 'present' | 'absent' | 'unknown';

const ACCOUNT_PROBE_TIMEOUT = 20_000;

export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async expectLoginForm(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'Login to your account' })).toBeVisible();
  }

  async expectLoggedOut(): Promise<void> {
    await expect(this.page.getByRole('link', { name: /Signup \/ Login/i })).toBeVisible();
  }

  async expectSignupForm(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'New User Signup!' })).toBeVisible();
  }

  async startSignup(user: TestUser): Promise<void> {
    await this.page.getByPlaceholder('Name').fill(user.name);
    await this.page.locator('[data-qa="signup-email"]').fill(user.email);

    // Confirm the form actually submitted, matching how completeAccountInformation()
    // below already guards its own POST. A bare click can leave the page untouched:
    // waiting only "if navigating" cannot tell a submission apart from nothing at all,
    // which reads as a missing duplicate-email message far later in the test.
    await actAndConfirmDemoRequest(this.page, {
      act: async () => this.page.getByRole('button', { name: 'Signup' }).click(),
      requestMatches: (request) => request.method() === 'POST' && new URL(request.url()).pathname === '/signup',
      operationName: 'Submitting the signup form',
      isCommitted: async () => this.hasLeftSignupForm(user.email)
    });

    await this.waitForLoginDomContentLoadedIfNavigating();
  }

  // Both outcomes of a submitted signup replace this page: a new user reaches the account
  // information step, and a duplicate gets the login page re-rendered with an error. Either
  // way the field no longer holds the submitted address, so this stays neutral about which
  // business outcome occurred — the calling scenario still asserts that.
  private async hasLeftSignupForm(submittedEmail: string): Promise<boolean> {
    const emailField = this.page.locator('[data-qa="signup-email"]');
    const stillPresent = await emailField.isVisible({ timeout: 2_000 }).catch(() => false);
    if (!stillPresent) return true;

    const currentValue = await emailField.inputValue().catch(() => submittedEmail);
    return currentValue !== submittedEmail;
  }

  async completeAccountInformation(user: TestUser): Promise<void> {
    await expectHealthyDemoPage(this.page);
    await expect(this.page.getByText('Enter Account Information')).toBeVisible();
    await this.fillAccountInformationFields(user);
    await actAndConfirmDemoRequest(this.page, {
      act: async () => this.page.getByRole('button', { name: 'Create Account' }).click(),
      requestMatches: (request) => {
        const url = new URL(request.url());
        return request.method() === 'POST' && url.pathname === '/signup';
      },
      operationName: 'Creating the customer account',
      // Creating the account navigates to /account_created, so replaying the click after a
      // missed or unanswered request would press a control that is gone — and would risk a
      // second registration for the same generated user.
      isCommitted: async () => this.hasReachedAccountCreated()
    });

    try {
      await expectHealthyDemoPage(this.page);
    } catch (error) {
      if (isTransientDemoPageError(error)) {
        throw new Error(UNCERTAIN_ACCOUNT_CREATION_ERROR, { cause: error });
      }

      throw error;
    }

    await expect(this.page).toHaveURL(/\/account_created/, { timeout: DEMO_POST_SUBMIT_TIMEOUT });
  }

  private async hasReachedAccountCreated(): Promise<boolean> {
    if (!/\/account_created/.test(this.page.url())) return false;

    return becomesVisible(this.page.locator('[data-qa="account-created"]'), 2_000);
  }

  private async fillAccountInformationFields(user: TestUser): Promise<void> {
    const titleRadio = this.page.locator('#id_gender1');

    await titleRadio.check();
    await expect(titleRadio).toBeChecked({ timeout: 1_000 });
    await this.page.locator('#password').fill(user.password);
    await this.page.locator('#days').selectOption(user.birthDay);
    await this.page.locator('#months').selectOption(user.birthMonth);
    await this.page.locator('#years').selectOption(user.birthYear);
    await this.page.locator('#newsletter').check();
    await this.page.locator('#optin').check();
    await this.page.locator('#first_name').fill(user.firstName);
    await this.page.locator('#last_name').fill(user.lastName);
    await this.page.locator('#company').fill(user.company);
    await this.page.locator('#address1').fill(user.address1);
    await this.page.locator('#address2').fill(user.address2);
    await this.page.locator('#country').selectOption(user.country);
    await this.page.locator('#state').fill(user.state);
    await this.page.locator('#city').fill(user.city);
    await this.page.locator('#zipcode').fill(user.zipCode);
    await this.page.locator('#mobile_number').fill(user.mobileNumber);
  }

  // Establishes whether the customer's account exists by using its own credentials, and
  // leaves the session logged in when it does. A rejected login is the only proof of
  // absence the demo site offers: /delete_account shows "Account Deleted!" to logged-out
  // visitors too, so that page proves nothing. Inconclusive answers report 'unknown'
  // rather than guess. Logging in is idempotent, so this is safe to run at any point.
  async logInIfAccountExists(user: Pick<TestUser, 'email' | 'password'>): Promise<AccountPresence> {
    const logoutLink = this.page.getByRole('link', { name: 'Logout' });
    const invalidLoginMessage = this.page.getByText('Your email or password is incorrect!');

    await gotoDemoPage(this.page, '/login');
    if (await becomesVisible(logoutLink, 2_000)) {
      return 'present';
    }

    await this.expectLoginForm();
    await this.submitLogin(user.email, user.password);

    // Each branch settles on its own, so the loser never becomes an unhandled rejection.
    return Promise.race([
      logoutLink.waitFor({ state: 'visible', timeout: ACCOUNT_PROBE_TIMEOUT }).then(
        () => 'present' as const,
        () => 'unknown' as const
      ),
      invalidLoginMessage.waitFor({ state: 'visible', timeout: ACCOUNT_PROBE_TIMEOUT }).then(
        () => 'absent' as const,
        () => 'unknown' as const
      )
    ]);
  }

  async loginSuccessfully(email: string, password: string): Promise<void> {
    const emailInput = this.page.locator('[data-qa="login-email"]');
    const passwordInput = this.page.locator('[data-qa="login-password"]');
    const loginButton = this.page.getByRole('button', { name: 'Login' });
    const logoutLink = this.page.getByRole('link', { name: 'Logout' });

    await actAndExpectHealthyNavigation(this.page, {
      act: async () => {
        await emailInput.fill(email);
        await passwordInput.fill(password);
        await loginButton.click();
      },
      expectReady: async () => {
        await expect(logoutLink).toBeVisible();
      },
      recover: async () => {
        await gotoDemoPage(this.page, '/login');
      },
      retryOnNavigationTimeout: true
    });
  }

  private async submitLogin(email: string, password: string): Promise<void> {
    await this.page.locator('[data-qa="login-email"]').fill(email);
    await this.page.locator('[data-qa="login-password"]').fill(password);
    await this.page.getByRole('button', { name: 'Login' }).click();
  }

  async loginExpectingRejection(email: string, password: string): Promise<void> {
    await actAndExpectHealthyNavigation(this.page, {
      act: async () => {
        // The login POST can replace /login at the same URL after the click returns.
        await Promise.all([
          this.page.waitForEvent('framenavigated', (frame) => frame === this.page.mainFrame()),
          this.submitLogin(email, password)
        ]);
        await this.page.waitForLoadState('domcontentloaded');
      },
      expectReady: async () => {
        await expect(this.page.getByText('Your email or password is incorrect!')).toBeVisible();
      },
      recover: async () => {
        await gotoDemoPage(this.page, '/login');
      }
    });
  }

  async expectExistingEmailMessage(): Promise<void> {
    await expect(this.page.getByText('Email Address already exist!')).toBeVisible();
  }

  private async waitForLoginDomContentLoadedIfNavigating(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded', { timeout: 5_000 }).catch(() => undefined);
  }
}

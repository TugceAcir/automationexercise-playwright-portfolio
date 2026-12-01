import { test, expect } from '../../fixtures/pages.fixture';
import { expectHealthyDemoPage, reloadDemoPage } from '../../pages/app-navigation';
import { createTestUser } from '../../test-data/user.factory';
import { deleteAccountIfPresent, expectHtml5ValidationMessage, logInExistingCustomer, logOut, registerCustomer } from '../support/test-actions';

test.describe('Authentication and account lifecycle', () => {
  test('@AUTH001 @auth @smoke new customer can register and delete the account', async ({ homePage, loginPage, accountPage }) => {
    const user = createTestUser('register');

    await homePage.open();
    await homePage.navigateToSignupLogin();
    await loginPage.expectSignupForm();
    await loginPage.startSignup(user);
    await loginPage.completeAccountInformation(user);
    await accountPage.expectAccountCreated();
    await accountPage.continueAfterAccountCreated();
    await accountPage.expectLoggedInAs(user.name);

    await accountPage.deleteAccount(user);
  });

  test('@AUTH002 @auth @regression invalid login shows a clear error', async ({ homePage, loginPage }) => {
    await homePage.open();
    await homePage.navigateToSignupLogin();
    await loginPage.expectLoginForm();

    await loginPage.loginExpectingRejection('not-a-real-user@example.com', 'wrong-password');
  });

  test('@AUTH003 @auth @regression @session logout survives a refresh and the customer can log back in', async ({ page, loginPage }) => {
    const user = createTestUser('login');

    try {
      await registerCustomer(page, user);
      await logOut(page);

      await reloadDemoPage(page);
      await loginPage.expectLoggedOut();

      await logInExistingCustomer(page, user);
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@AUTH004 @auth @regression signup blocks an email that already exists', async ({ page, homePage, loginPage }) => {
    const user = createTestUser('duplicate');

    try {
      await registerCustomer(page, user);
      await logOut(page);

      await homePage.open();
      await homePage.navigateToSignupLogin();
      await loginPage.startSignup(user);

      await loginPage.expectExistingEmailMessage();
    } finally {
      await logInExistingCustomer(page, user).catch(() => undefined);
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@AUTH005 @auth @negative login requires email and password', async ({ homePage, loginPage, page }) => {
    await homePage.open();
    await homePage.navigateToSignupLogin();
    await loginPage.expectLoginForm();

    await page.getByRole('button', { name: 'Login' }).click();

    await expectHtml5ValidationMessage(page.locator('[data-qa="login-email"]'), /fill out this field|required/i);
  });

  test('@AUTH006 @auth @negative signup requires name and a valid email', async ({ homePage, loginPage, page }) => {
    await homePage.open();
    await homePage.navigateToSignupLogin();
    await loginPage.expectSignupForm();

    await page.getByRole('button', { name: 'Signup' }).click();
    await expectHtml5ValidationMessage(page.getByPlaceholder('Name'), /fill out this field|required/i);

    await page.getByPlaceholder('Name').fill('Invalid Email User');
    await page.locator('[data-qa="signup-email"]').fill('not-an-email');
    await page.getByRole('button', { name: 'Signup' }).click();

    await expectHtml5ValidationMessage(page.locator('[data-qa="signup-email"]'), /include an '@'|valid email|email address/i);
  });

  test('@AUTH007 @auth @edge signup accepts names with punctuation and spaces', async ({ page }) => {
    const user = {
      ...createTestUser('edge-name'),
      name: "QA Edge O'Connor-Smith Jr."
    };

    try {
      await registerCustomer(page, user);
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@AUTH008 @auth @session logged-in session survives page refresh', async ({ page, accountPage }) => {
    const user = createTestUser('refresh');

    try {
      await registerCustomer(page, user);

      await reloadDemoPage(page);

      await accountPage.expectLoggedInAs(user.name);
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@AUTH009 @auth @session logged-in session survives browser back navigation', async ({ page, accountPage }) => {
    const user = createTestUser('back');

    try {
      await registerCustomer(page, user);
      await accountPage.navigateToProducts();
      await expect(page).toHaveURL(/\/products/);

      await page.goBack();

      await expectHealthyDemoPage(page);
      await accountPage.expectLoggedInAs(user.name);
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });

  test('@AUTH010 @auth @negative login rejects an incorrect password containing punctuation', async ({ page, loginPage }) => {
    const user = createTestUser('rejected-login');

    try {
      await registerCustomer(page, user);
      await logOut(page);

      await loginPage.loginExpectingRejection(user.email, "Wrong password! It's only a test.");

      await loginPage.expectLoggedOut();
    } finally {
      await deleteAccountIfPresent(page, user);
    }
  });
});

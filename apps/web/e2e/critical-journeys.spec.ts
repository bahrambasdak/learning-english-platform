import { expect, test, type Page } from "@playwright/test";

const learner = {
  id: "61e99ddb-ea15-4f69-9842-6af98961e853",
  email: "learner@example.com",
};

async function mockAuthenticatedDashboard(page: Page) {
  await page.route("**/api/v1/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: learner }),
    });
  });
  await page.route("**/api/v1/scenarios*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: "973efb7f-d267-405c-a21b-1809fc724ab4",
            slug: "professional-introduction",
            title: "Introduce yourself professionally",
            prompt: "Introduce yourself and describe your role.",
            context: "Workplace communication",
            difficulty: "BEGINNER",
          },
        ],
      }),
    });
  });
  await page.route("**/api/v1/sessions*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [] }),
    });
  });
}

test("login submits credentials and opens the dashboard", async ({ page }) => {
  await mockAuthenticatedDashboard(page);

  let submittedBody: unknown;
  await page.route("**/api/v1/auth/login", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: learner }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("Email").fill(" Learner@Example.com ");
  await page.getByLabel("Password").fill("a-secure-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(learner.email)).toBeVisible();
  expect(submittedBody).toEqual({
    email: "Learner@Example.com",
    password: "a-secure-password",
  });
});

test("registration submits account details and asks the learner to verify email", async ({ page }) => {
  let submittedBody: unknown;
  await page.route("**/api/v1/auth/register", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({
        message: "If the account is eligible, we will send an email with next steps.",
      }),
    });
  });

  await page.goto("/register");
  await page.getByLabel("Email").fill("Learner@Example.com");
  await page.getByLabel("Password").fill("a-secure-password");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/register$/);
  await expect(
    page.getByText(/we’ll send a verification link/i),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Resend verification email" }),
  ).toHaveAttribute("href", "/verify-email");
  expect(submittedBody).toEqual({
    email: "Learner@Example.com",
    password: "a-secure-password",
  });
});

test("verification link confirms the account without exposing a session", async ({
  page,
}) => {
  let submittedBody: unknown;
  await page.route("**/api/v1/auth/verify-email", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ message: "Email verified." }),
    });
  });

  await page.goto("/verify-email?token=single-use-verification-token");

  await expect(
    page.getByText("Your email is verified. You can now sign in."),
  ).toBeVisible();
  expect(submittedBody).toEqual({ token: "single-use-verification-token" });
});

test("learner can request a password reset email", async ({ page }) => {
  let submittedBody: unknown;
  await page.route("**/api/v1/auth/password-reset/request", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ message: "If the account is eligible, we will email next steps." }),
    });
  });

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(learner.email);
  await page.getByRole("button", { name: "Send reset link" }).click();

  await expect(
    page.getByText(/we’ll send a password reset link/i),
  ).toBeVisible();
  expect(submittedBody).toEqual({ email: learner.email });
});

test("password reset submits the single-use token and new password", async ({
  page,
}) => {
  let submittedBody: unknown;
  await page.route("**/api/v1/auth/password-reset/complete", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({ status: 204 });
  });

  await page.goto("/reset-password?token=single-use-reset-token");
  await page.getByLabel("New password").fill("a-new-secure-password");
  await page.getByRole("button", { name: "Reset password" }).click();

  await expect(
    page.getByText("Your password has been reset. You can sign in now."),
  ).toBeVisible();
  expect(submittedBody).toEqual({
    token: "single-use-reset-token",
    password: "a-new-secure-password",
  });
});

test("password reset page explains how to replace a missing token", async ({
  page,
}) => {
  await page.goto("/reset-password");

  await expect(
    page.getByRole("link", { name: "Request a new link" }),
  ).toHaveAttribute("href", "/forgot-password");
});

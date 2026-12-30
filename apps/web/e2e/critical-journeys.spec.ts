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

test("registration submits account details and opens the dashboard", async ({ page }) => {
  await mockAuthenticatedDashboard(page);

  let submittedBody: unknown;
  await page.route("**/api/v1/auth/register", async (route) => {
    submittedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ user: learner }),
    });
  });

  await page.goto("/register");
  await page.getByLabel("Email").fill("Learner@Example.com");
  await page.getByLabel("Password").fill("a-secure-password");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(learner.email)).toBeVisible();
  expect(submittedBody).toEqual({
    email: "Learner@Example.com",
    password: "a-secure-password",
  });
});

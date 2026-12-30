import { expect, test } from "@playwright/test";

test("login submits credentials and opens the dashboard", async ({ page }) => {
  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "61e99ddb-ea15-4f69-9842-6af98961e853",
          email: "learner@example.com",
        },
      }),
    });
  });
  await page.route("**/api/v1/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "61e99ddb-ea15-4f69-9842-6af98961e853",
          email: "learner@example.com",
        },
      }),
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

  await page.goto("/login");
  await page.getByLabel("Email").fill("learner@example.com");
  await page.getByLabel("Password").fill("a-secure-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("learner@example.com")).toBeVisible();
});

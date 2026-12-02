import { test, expect } from "@playwright/test";

async function openDemo(page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Get started/ })).toBeVisible();
  await page.getByRole("button", { name: /Get started/ }).click();
  await expect(page.locator(".demo-banner")).toContainText("DEMO ENVIRONMENT", { timeout: 15000 });
  await expect(page.getByRole("heading", { name: /MegaVolt/i })).toBeVisible();
}

test("public landing page opens the isolated demo directly", async ({ page }) => {
  await openDemo(page);
  await expect(page.getByText(/All sites, people, vehicles, profiles and results are synthetic/i)).toBeVisible();
});

test("demo feature navigation is accessible", async ({ page }) => {
  await openDemo(page);
  const navigation = page.getByRole("navigation", { name: "Demo feature navigation" });
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  for (const label of ["Organization & sites", "Vehicle fleet", "Charging requests", "Smart coordination", "Interactive simulation", "Load analytics", "History & comparison", "AI assistant", "Notifications", "Find EV Stations"]) {
    await navigation.getByRole("button", { name: label }).click();
    await expect(navigation.getByRole("button", { name: label })).toHaveAttribute("aria-current", "page");
  }
});

test("mobile landing navigation opens and follows section links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const trigger = page.locator('.landing-mobile-menu summary[aria-label="Open navigation"]');
  await expect(trigger).toBeVisible();
  await trigger.click();
  const nav = page.getByRole("navigation", { name: "Main navigation" }).last();
  await expect(nav).toBeVisible();
  await nav.getByRole("link", { name: "Features" }).click();
  await expect(page).toHaveURL(/#features$/);
});

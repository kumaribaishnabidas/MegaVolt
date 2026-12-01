import { test, expect } from "@playwright/test";

async function openDashboard(page) {
  await page.goto("/");
  const explore = page.getByRole("button", { name: /Get started/ });
  await expect(explore).toBeVisible();
  await explore.click();
  await expect(page.locator(".workspace-layout")).toBeVisible();
}

test("dashboard loads and primary navigation is accessible", async ({ page }) => {
  await openDashboard(page);
  await expect(page).toHaveTitle(/MegaVolt/i);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole("button", { name: "Homepage" })).toHaveAttribute("aria-current", "page");
  for (const label of ["Vehicle requests", "Building demand", "Charging plan", "Saved runs", "Compare scenarios", "Benchmarks", "Device readings", "System status", "Energy intelligence"]) {
    await navigation.getByRole("button", { name: label }).click();
    await expect(navigation.getByRole("button", { name: label })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByRole("heading", { name: /Energy intelligence/ })).toBeVisible();
});

test("command palette supports navigation and Escape", async ({ page }) => {
  await openDashboard(page);
  await page.getByRole("button", { name: /Quick navigation/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.getByRole("textbox", { name: "Search navigation" }).fill("charging plan");
  await dialog.getByRole("button", { name: /Charging plan/ }).click();
  await expect(page.getByRole("button", { name: "Charging plan" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: /Quick navigation/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("mobile navigation can open and navigate", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDashboard(page);
  const trigger = page.getByRole("button", { name: /Navigation menu/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const nav = page.locator("#mobile-navigation");
  await expect(nav).toBeVisible();
  await nav.getByRole("button", { name: "Vehicle requests" }).click();
  await expect(page.getByRole("button", { name: /Navigation menu/ })).toContainText("Vehicle requests");
});

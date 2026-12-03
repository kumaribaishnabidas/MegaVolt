import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public homepage has no serious or critical WCAG accessibility violations", async ({ page }) => {
  await page.goto("/");
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const seriousOrCritical = report.violations.filter(v => v.impact === "serious" || v.impact === "critical");
  expect(seriousOrCritical, seriousOrCritical.map(v => `${v.id}: ${v.help} (${v.nodes.length} elements)`).join("\n")).toEqual([]);
});

test("public homepage has no serious or critical WCAG violations in light mode", async ({ page }) => {
  await page.goto("/");
  const themeToggle = page.getByRole("button", { name: /Light mode/i });
  await themeToggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const seriousOrCritical = report.violations.filter(v => v.impact === "serious" || v.impact === "critical");
  expect(seriousOrCritical, seriousOrCritical.map(v => `${v.id}: ${v.help} (${v.nodes.length} elements)`).join("\n")).toEqual([]);
});

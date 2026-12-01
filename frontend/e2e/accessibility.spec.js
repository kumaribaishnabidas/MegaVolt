import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("homepage has no critical WCAG accessibility violations", async ({ page }) => {
  await page.goto("/");
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const seriousOrCritical = report.violations.filter(v => v.impact === "serious" || v.impact === "critical");
  expect(seriousOrCritical, seriousOrCritical.map(v => `${v.id}: ${v.help} (${v.nodes.length} elements)`).join("\n")).toEqual([]);
});

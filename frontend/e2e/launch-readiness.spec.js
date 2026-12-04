import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public legal pages have standalone URLs and page metadata", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  await expect(page).toHaveTitle(/Privacy Policy/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://megavolt-web.onrender.com/privacy");
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
  await expect(page).toHaveTitle(/Terms of Service/);
});

test("optional analytics and diagnostics are off until the visitor chooses", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.removeItem("megavolt-cookie-consent"));
  await page.reload();
  const banner = page.getByRole("complementary", { name: "Privacy preferences" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Reject optional" }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("megavolt-cookie-consent")));
  expect(saved).toMatchObject({ essential: true, analytics: false, diagnostics: false });
  await page.locator(".cookie-settings-launcher").click();
  const dialog = page.getByRole("dialog", { name: "Cookie and storage preferences" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Website analytics/).check();
  await dialog.getByRole("button", { name: "Save choices" }).click();
  const updated = await page.evaluate(() => JSON.parse(localStorage.getItem("megavolt-cookie-consent")));
  expect(updated.analytics).toBe(true);
  expect(updated.diagnostics).toBe(false);
});

test("robots and sitemap are served and include the public legal pages", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  expect(await robots.text()).toContain("Sitemap: https://megavolt-web.onrender.com/sitemap.xml");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  const xml = await sitemap.text();
  expect(xml).toContain("https://megavolt-web.onrender.com/privacy");
  expect(xml).toContain("https://megavolt-web.onrender.com/terms");
});

test("unknown paths show the branded not-found page and are not indexed", async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This page is unavailable." })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("public page has no broken in-page anchors or images without alternative text", async ({ page }) => {
  await page.goto("/");
  const audit = await page.evaluate(() => {
    const brokenAnchors = [...document.querySelectorAll('a[href^="#"]')]
      .map((anchor) => anchor.getAttribute("href"))
      .filter((href) => href && href !== "#" && !document.getElementById(decodeURIComponent(href.slice(1))));
    const imagesWithoutAlt = [...document.images]
      .filter((image) => !image.hasAttribute("alt") || !image.getAttribute("alt").trim())
      .map((image) => image.src);
    return { brokenAnchors, imagesWithoutAlt };
  });
  expect(audit.brokenAnchors).toEqual([]);
  expect(audit.imagesWithoutAlt).toEqual([]);
});

test("local links on the public homepage resolve", async ({ page, request }) => {
  await page.goto("/");
  const paths = await page.locator('a[href^="/"]').evaluateAll((anchors) =>
    [...new Set(anchors.map((anchor) => anchor.getAttribute("href")).filter(Boolean))]
  );
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.ok(), `Expected local link ${path} to resolve`).toBeTruthy();
  }
});

test("demo assistant form has a labelled input and prevents empty submission", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Get started/i }).click();
  await expect(page.locator(".demo-banner")).toContainText("DEMO ENVIRONMENT", { timeout: 15000 });
  await page.getByRole("navigation", { name: "Demo feature navigation" }).getByRole("button", { name: "AI assistant" }).click();
  const question = page.getByRole("textbox", { name: "Ask about demo results" });
  await expect(question).toBeVisible();
  const form = page.locator("form").filter({ has: question });
  const submit = form.getByRole("button", { name: /Ask MegaVolt/ });
  await expect(submit).toBeDisabled();
  await question.fill("Summarize the latest synthetic charging run.");
  await expect(submit).toBeEnabled();
});

test("privacy preferences dialog has no serious or critical accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Customize" }).click();
  const dialog = page.getByRole("dialog", { name: "Cookie and storage preferences" });
  await expect(dialog).toBeVisible();
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const seriousOrCritical = report.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  expect(seriousOrCritical, seriousOrCritical.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
});

test("landing page remains within the basic document-load budget", async ({ page }) => {
  await page.goto("/");
  const timings = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    return { domContentLoaded: navigation?.domContentLoadedEventEnd || 0 };
  });
  expect(timings.domContentLoaded).toBeLessThan(8000);
});

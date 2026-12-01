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


test("research experiments expose statistical details and downloadable reports", async ({ page }) => {
  await page.route("**/api/simulation/history?limit=100", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/energy/research/experiments?limit=50", (route) => route.fulfill({
    json: {
      count: 1,
      items: [{
        id: 7,
        name: "Repeated evening trials",
        description: "Synthetic repeatability test",
        algorithm_version: "phase1-cp-sat-v1",
        data_provenance: "synthetic_demo",
        source_run_ids: [12, 15],
        run_count: 2,
        created_at: "2026-12-01T10:00:00+00:00",
        metrics: {
          per_run: [{
            run_id: 12,
            created_at: "2026-12-01T10:00:00+00:00",
            solver_status: "OPTIMAL",
            data_provenance: "synthetic_demo",
            site_limit_kw: 50,
            slot_minutes: 60,
            ev_count: 4,
            metrics: { peak_reduction_kw: 8, mean_fulfillment_percent: 90 },
          }],
          distributions: {
            peak_reduction_kw: { count: 2, mean: 8.5, median: 8.5, sample_stddev: 0.7, min: 8, max: 9 },
          },
          runtime_seconds: null,
        },
      }],
    },
  }));

  await openDashboard(page);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Benchmarks" }).click();
  await expect(page.getByRole("heading", { name: "Saved multi-run experiments" })).toBeVisible();
  await expect(page.getByText("Repeated evening trials")).toBeVisible();

  await page.getByText("Inspect statistical details and source runs").click();
  await expect(page.getByText("0.700")).toBeVisible();
  await expect(page.getByText("Run #12")).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("megavolt-experiment-7.csv");

  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await jsonDownload).suggestedFilename()).toBe("megavolt-experiment-7.json");
});


test("saved experiment comparison flags incompatible configurations and exports reports", async ({ page }) => {
  const summary = (id, name) => ({
    id, name, algorithm_version: "phase1-cp-sat-v1", data_provenance: "synthetic_demo",
    source_run_ids: [id * 10, id * 10 + 1], run_count: 2,
    created_at: "2026-12-01T10:00:00+00:00",
    metrics: { distributions: { peak_reduction_kw: { mean: id === 7 ? 8 : 6 } } },
  });
  const detail = (id, siteLimit) => ({
    ...summary(id, "Experiment " + id),
    metrics: {
      per_run: [{ run_id: id * 10, site_limit_kw: siteLimit, slot_minutes: 60, ev_count: 4 }],
      distributions: {
        peak_reduction_kw: { count: 1, mean: id === 7 ? 8 : 6 },
        mean_fulfillment_percent: { count: 1, mean: 90 },
      },
    },
  });
  await page.route("**/api/simulation/history?limit=100", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/energy/research/experiments?limit=50", (route) => route.fulfill({
    json: { count: 2, items: [summary(7, "Experiment 7"), summary(8, "Experiment 8")] },
  }));
  await page.route("**/api/energy/research/experiments/7", (route) => route.fulfill({ json: detail(7, 50) }));
  await page.route("**/api/energy/research/experiments/8", (route) => route.fulfill({ json: detail(8, 60) }));

  await openDashboard(page);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Benchmarks" }).click();
  await page.getByLabel("First experiment").selectOption("7");
  await page.getByLabel("Second experiment").selectOption("8");
  await page.getByRole("button", { name: "Compare experiments" }).click();

  await expect(page.getByText(/not directly comparable/i)).toBeVisible();
  await expect(page.getByText(/Site limit, slot duration, or fleet size differs/i)).toBeVisible();
  await expect(page.getByText("-2.000")).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export comparison CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("megavolt-research-comparison.csv");
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export comparison JSON" }).click();
  expect((await jsonDownload).suggestedFilename()).toBe("megavolt-research-comparison.json");
});


test("research trend analysis groups matched experiments and exports chronological reports", async ({ page }) => {
  const experiment = (id) => ({
    id, name: "Trend trial " + id, algorithm_version: "phase1-cp-sat-v1",
    data_provenance: "synthetic_demo", run_count: 2,
    created_at: `2026-12-0${id}T10:00:00Z`,
    metrics: {
      per_run: [
        { site_limit_kw: 50, slot_minutes: 60, ev_count: 4 },
        { site_limit_kw: 50, slot_minutes: 60, ev_count: 4 },
      ],
      distributions: { peak_reduction_kw: { mean: id * 2 }, unmet_energy_kwh: { mean: id } },
    },
  });
  const items = [experiment(1), experiment(2), experiment(3)];
  await page.route("**/api/simulation/history?limit=100", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/energy/research/experiments?limit=50", (route) => route.fulfill({ json: { count: 3, items } }));
  for (const item of items) {
    await page.route(`**/api/energy/research/experiments/${item.id}`, (route) => route.fulfill({ json: item }));
  }

  await openDashboard(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Benchmarks" }).click();
  const trendSection = page.getByRole("region", { name: "Research trend analysis" });
  for (const item of items) await trendSection.getByLabel(new RegExp("Trend trial " + item.id)).check();
  await trendSection.getByRole("button", { name: "Analyze experiment trends" }).click();
  await expect(trendSection.getByText("Matched configuration group 1")).toBeVisible();
  await expect(trendSection.getByRole("cell", { name: "#1 · Trend trial 1" })).toBeVisible();
  await expect(trendSection.getByText("6.000")).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await trendSection.getByRole("button", { name: "Export trend CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("megavolt-research-trends.csv");
  const jsonDownload = page.waitForEvent("download");
  await trendSection.getByRole("button", { name: "Export trend JSON" }).click();
  expect((await jsonDownload).suggestedFilename()).toBe("megavolt-research-trends.json");
});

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


test("what-if studio varies charger power assumptions and exports scenario results", async ({ page }) => {
  const scenario = { site_limit_kw: 100, slot_minutes: 60, building_load_kw: [20, 30], evs: [
    { id: "EV-1", arrival_slot: 0, departure_slot: 2, required_energy_kwh: 6, max_power_kw: 7.2, priority: 1 },
    { id: "EV-2", arrival_slot: 0, departure_slot: 2, required_energy_kwh: 10, max_power_kw: 11, priority: 2 },
  ] };
  const requests = [];
  await page.route("**/api/demo/scenario", (route) => route.fulfill({ json: scenario }));
  await page.route("**/api/simulation/registered-scenario?soft=true", (route) => route.fulfill({ status: 404, json: { detail: "No saved site scenario" } }));
  await page.route("**/api/simulation/run", async (route) => {
    const body = route.request().postDataJSON(); requests.push(body);
    await route.fulfill({ json: { status: "OPTIMAL", history_id: requests.length, metrics: { uncontrolled_peak_kw: 70, coordinated_peak_kw: Math.min(65, body.site_limit_kw), peak_reduction_kw: 5, total_energy_delivered_kwh: 12, total_energy_unmet_kwh: 4, completion_rate_percent: 75 } } });
  });
  await openDashboard(page);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Compare scenarios" }).click();
  await expect(page.getByRole("heading", { name: "What-if Simulation Studio" })).toBeVisible();
  await page.getByLabel("Assumed charger power").selectOption("0.5");
  await page.getByLabel("Fleet size assumption").selectOption("2");
  await page.getByRole("button", { name: "Run sensitivity sweep" }).click();
  await expect(page.getByText("Scenario result matrix")).toBeVisible();
  await expect.poll(() => requests.length).toBe(5);
  expect(requests[0].evs).toHaveLength(4);
  expect(requests[0].evs.map((ev) => ev.max_power_kw)).toEqual([3.6, 5.5, 3.6, 5.5]);
  expect(requests.every((body) => body.data_provenance === "synthetic_demo")).toBeTruthy();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export scenario CSV" }).click();
  expect((await download).suggestedFilename()).toBe("megavolt-what-if-scenarios.csv");
});


test("what-if studio runs a bounded multi-variable research matrix", async ({ page }) => {
  const scenario = { site_limit_kw: 100, slot_minutes: 60, building_load_kw: [20, 30], evs: [
    { id: "EV-1", arrival_slot: 0, departure_slot: 2, required_energy_kwh: 6, max_power_kw: 7.2, priority: 1 },
    { id: "EV-2", arrival_slot: 0, departure_slot: 2, required_energy_kwh: 10, max_power_kw: 11, priority: 2 },
  ] };
  const requests = [];
  await page.route("**/api/demo/scenario", (route) => route.fulfill({ json: scenario }));
  await page.route("**/api/simulation/registered-scenario?soft=true", (route) => route.fulfill({ status: 404, json: { detail: "No saved site scenario" } }));
  await page.route("**/api/simulation/run", async (route) => {
    const body = route.request().postDataJSON(); requests.push(body);
    await route.fulfill({ json: { status: "OPTIMAL", history_id: requests.length, metrics: { uncontrolled_peak_kw: 70, coordinated_peak_kw: Math.min(65, body.site_limit_kw), peak_reduction_kw: 5, total_energy_delivered_kwh: 12, total_energy_unmet_kwh: 4, completion_rate_percent: 75 } } });
  });
  await openDashboard(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Compare scenarios" }).click();
  await page.getByLabel("Run multi-variable comparison matrix").check();
  await page.getByRole("button", { name: "Run 27-scenario matrix" }).click();
  await expect.poll(() => requests.length, { timeout: 30000 }).toBe(27);
  await expect(page.getByText("Scenario result matrix")).toBeVisible();
  expect(new Set(requests.map((body) => body.site_limit_kw)).size).toBe(3);
  expect(new Set(requests.map((body) => body.evs.length)).size).toBe(3);
  expect(requests.every((body) => body.data_provenance === "synthetic_demo")).toBeTruthy();
  expect(requests).toHaveLength(27);
});


test("energy sensitivity matrix exports complete assumptions and scenario results", async ({ page }) => {
  await page.route("**/api/simulation/history?limit=100", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/energy/scenario-sensitivity", async (route) => {
    const payload = route.request().postDataJSON();
    expect(payload.building_load_kw).toHaveLength(4);
    expect(payload.solar_factors).toEqual([0, 0.5, 1, 1.5]);
    await route.fulfill({ json: {
      combination_count: 1,
      combinations: [{
        solar_factor: 1, tariff_factor: 1, carbon_factor: 1,
        total_solar_energy_kwh: 26, total_grid_energy_kwh: 100,
        peak_grid_import_kw: 40, estimated_grid_cost: 650,
        estimated_grid_emissions_kg_co2e: 70, final_battery_soc_kwh: 0,
      }],
      assumption_note: "User-supplied scenario assumptions only.",
      optimizer_schedule_modified: false,
    }});
  });
  await openDashboard(page);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Energy intelligence" }).click();
  await page.getByLabel("Solar multipliers").fill("0, 0, 1");
  await page.getByRole("button", { name: "Run sensitivity matrix" }).click();
  await expect(page.getByText("Solar factors must contain unique values.")).toBeVisible();
  await page.getByLabel("Solar multipliers").fill("0, 0.5, 1, 1.5");
  await page.getByLabel("Building load (kW)").first().fill("28,,31,26");
  await page.getByRole("button", { name: "Run sensitivity matrix" }).click();
  await expect(page.getByText("Building load contains an empty value.")).toBeVisible();
  await page.getByLabel("Building load (kW)").first().fill("28, 34, 31, 26");
  await page.getByRole("button", { name: "Run sensitivity matrix" }).click();
  await expect(page.getByText("1 scenarios evaluated")).toBeVisible();
  await expect(page.getByText("User-supplied scenario assumptions only.")).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await csvDownload).suggestedFilename()).toBe("megavolt-energy-sensitivity.csv");

  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await jsonDownload).suggestedFilename()).toBe("megavolt-energy-sensitivity.json");
});

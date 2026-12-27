import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type Static } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { Dashboard, PrinterKind, type Status } from "../src/contract.ts";
import printerWeb from "../src/web.tsx";

function Page() {
	return <PageView current page={usePageView()} />;
}

async function dashboard(data: Static<typeof Status>, frame: () => Promise<string>) {
	const pi = ids.workspace("pi");
	const printer = ids.thing("p1", PrinterKind);
	const report = standInValue(data);
	const page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [{ thing: printer, kind: PrinterKind.name, name: "Studio", ticks: ["read"] }],
			},
			serve: [
				standIn(PrinterKind, ({ self }) => ({
					status: () => report.watch(self),
					frame,
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences", "translations"],
			facets: [{ name: "edikabe.bambulab", facet: printerWeb }],
			address: `/w/${pi}/t/${printer}?view=${Dashboard}`,
		},
		context,
	);
	return { page, report, printer };
}

it("shows live temperatures, progress, AMS and errors only with Read", async () => {
	let calls = 0;
	const { page, report, printer } = await dashboard(
		{
			state: "RUNNING",
			progress: 0,
			nozzle: 210,
			bed: 55,
			remaining: 30,
			slots: [
				{ id: "A1", type: "PLA", color: "#112233" },
				{
					id: "1.3",
					type: "PLA",
					color: "#F99963",
					product: "PLA Matte",
					reference: "A01-A2",
					filamentId: "GFA01",
				},
			],
		},
		async () => (++calls === 2 ? "error" : "/9j/AAAA"),
	);
	try {
		page.render(<Page />);
		await page.screen.findByText(/210°C/);
		await page.screen.findByText(/55°C/);
		await page.screen.findByText(/30 min/);
		await page.screen.findByText(/1\.3 · PLA Matte · A01-A2 · GFA01 · #F99963/);
		await page.screen.findByText(/A1 · PLA · #112233/);
		assert.equal(page.screen.getByRole("progressbar").getAttribute("value"), "0");
		assert.equal(page.screen.queryByRole("button", { name: "Show camera" }), null);
		page.behavior.setTicks(printer, ["read", "camera"]);
		const show = await page.screen.findByRole("button", { name: "Show camera" });
		show.click();
		const img = await page.screen.findByRole("img", { name: "Camera" });
		assert.equal(img.getAttribute("src"), "data:image/jpeg;base64,/9j/AAAA");
		await waitFor(() => assert.ok(calls >= 3), { timeout: 1700 });
		page.screen.getByRole("button", { name: "Hide camera" }).click();
		await waitFor(() => assert.ok(!page.screen.queryByRole("img", { name: "Camera" })));
		report.set({ state: "OFFLINE", error: "Printer unavailable" });
		await page.screen.findByText("Printer unavailable");
		assert.equal(page.screen.queryByText(/210°C/), null);
		page.behavior.setTicks(printer, []);
		await waitFor(() => assert.ok(!page.screen.queryByText("Printer unavailable")));
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});

it("switches a live report between English and French without translating firmware or spool labels", async () => {
	const updated = new Date(2026, 3, 23, 16, 5, 6).getTime();
	const { page, report, printer } = await dashboard(
		{
			state: "RUNNING",
			updated,
			progress: 42.5,
			nozzle: 210.25,
			remaining: 30,
			slots: [
				{ id: "1.1", type: "Non identifié", color: "" },
				{ id: "1.2", type: "PLA", product: "Ice Blue", color: "#11AAFF" },
			],
		},
		async () => "error",
	);
	try {
		page.render(<Page />);
		await page.screen.findByText("Bambu Lab P2S · RUNNING");
		page.screen.getByText("Last report · Apr 23, 2026, 4:05:06 PM");
		page.screen.getByText("Progress · 42.5%");
		page.screen.getByText("Nozzle · 210.25°C");
		page.screen.getByText("1.1 · Unidentified filament");
		const progress = page.screen.getByRole("progressbar", { name: "Progress" });
		assert.equal(progress.getAttribute("aria-valuetext"), "42.5%");

		page.behavior.setLanguage("fr");
		const progression = await page.screen.findByRole("progressbar", { name: "Progression" });
		assert.match(progression.getAttribute("aria-valuetext") ?? "", /^42,5\s%$/);
		page.screen.getByText("Dernier relevé · 23 avr. 2026, 16:05:06");
		page.screen.getByText("Progression · 42,5 %");
		page.screen.getByText("Buse · 210,25 °C");
		page.screen.getByText("Temps restant · 30 min");
		page.screen.getByText("Plateau · —");
		page.screen.getByText("Bambu Lab P2S · RUNNING");
		page.screen.getByText("1.1 · Filament non identifié");
		page.screen.getByText("1.2 · Ice Blue · #11AAFF");
		page.behavior.setTicks(printer, ["read", "camera"]);
		(await page.screen.findByRole("button", { name: "Afficher la caméra" })).click();
		await page.screen.findByText("Caméra indisponible. Reconnexion automatique…");
		page.screen.getByRole("button", { name: "Masquer la caméra" }).click();

		report.set({ state: "Hors ligne", error: "Abonnement refusé" });
		await page.screen.findByText("Bambu Lab P2S · Hors ligne");
		page.screen.getByText("Abonnement MQTT refusé");
		page.screen.getByText("En attente d’un relevé");
		page.behavior.setLanguage("en");
		await page.screen.findByText("Bambu Lab P2S · Offline");
		assert.equal(page.screen.getByRole("alert").textContent, "MQTT subscription denied");
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});

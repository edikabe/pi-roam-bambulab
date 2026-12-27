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

it("shows live temperatures, progress, AMS and errors only with Read", async () => {
	let calls = 0;
	const pi = ids.workspace("pi");
	const printer = ids.thing("p1", PrinterKind);
	const report = standInValue<Static<typeof Status>>({
		state: "RUNNING",
		progress: 0,
		nozzle: 210,
		bed: 55,
		remaining: 30,
		slots: [
			{ id: "A1", type: "PLA", color: "#112233" },
			{ id: "1.3", type: "PLA", color: "#F99963", product: "PLA Matte", reference: "A01-A2", filamentId: "GFA01" },
		],
	});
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
					frame: async () => (++calls === 2 ? "error" : "/9j/AAAA"),
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "edikabe.bambulab", facet: printerWeb }],
			address: `/w/${pi}/t/${printer}?view=${Dashboard}`,
		},
		context,
	);
	try {
		page.render(<Page />);
		await page.screen.findByText(/210 °C/);
		await page.screen.findByText(/55 °C/);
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
		assert.equal(page.screen.queryByText(/210 °C/), null);
		page.behavior.setTicks(printer, []);
		await waitFor(() => assert.ok(!page.screen.queryByText("Printer unavailable")));
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});

import assert from "node:assert/strict";
import test from "node:test";
import { reduceReport } from "../src/telemetry.ts";

const initial = { state: "En attente" };
const report = (fields: object) => ({ print: { command: "push_status", ...fields } });
const live = reduceReport(
	initial,
	report({
		gcode_state: "RUNNING",
		mc_percent: 0,
		mc_remaining_time: 52,
		nozzle_temper: 220,
		ams: { ams: [{ id: "0", tray: [{ id: "0", tray_type: "PLA", tray_color: "00AE42FF" }, { id: "1" }] }] },
	}),
	10,
);
test("partial report retains temperatures, progress and AMS", () => {
	const next = reduceReport(live, report({ bed_temper: 55 }), 20);
	assert.deepEqual(next, { ...live, bed: 55, updated: 20 });
	assert.equal(next.progress, 0);
	assert.equal(next.slots?.[0]?.color, "#00AE42");
	assert.equal(next.slots?.[1]?.type, "Non identifié");
});
test("ignore unrelated frames and invalid numbers", () => {
	assert.equal(reduceReport(live, { info: {} }), live);
	assert.equal(reduceReport(live, report({ mc_percent: 120 })).progress, 0);
});
test("AMS disconnect clears old trays", () => {
	assert.deepEqual(reduceReport(live, report({ ams: { ams: [] } })).slots, []);
});
test("AMS exposes product, profile ID and variant without tag identifiers or stale labels", () => {
	const trayReport = (fields: object) => report({ ams: { ams: [{ id: 0, tray: [{ id: 0, ...fields }] }] } });
	const matte = reduceReport(
		live,
		trayReport({
			tray_type: "PLA",
			tray_color: "F99963FF",
			tray_info_idx: "GFA01",
			tray_sub_brands: "PLA Matte",
			tray_id_name: "A01-A2",
			tag_uid: "private",
			tray_uuid: "private",
		}),
	);
	assert.deepEqual(matte.slots?.[0], {
		id: "1.1",
		type: "PLA",
		color: "#F99963",
		product: "PLA Matte",
		filamentId: "GFA01",
		reference: "A01-A2",
	});
	const unknown = reduceReport(
		matte,
		trayReport({
			tray_type: "PLA",
			tray_color: "F99963FF",
			tray_info_idx: 42,
			tray_sub_brands: "",
			tray_id_name: "bad\nref",
		}),
	);
	assert.equal(unknown.slots?.[0]?.product, undefined);
	assert.equal(unknown.slots?.[0]?.filamentId, undefined);
	assert.equal(unknown.slots?.[0]?.reference, undefined);
});

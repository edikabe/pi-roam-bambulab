import assert from "node:assert/strict";
import test from "node:test";
import { createLanguage } from "@earendil-works/pi-roam/v1";
import { messages } from "../src/messages.ts";
import { errors, reportKey, states } from "../src/report-values.ts";

const fr = messages.in(
	createLanguage("fr", { catalogs: new Map(), own: new Map(), locales: [] }, (report) => {
		assert.fail(`Unexpected language fallback: ${report.key}`);
	}),
);
const en = messages.in(undefined);

test("permission and dashboard messages render in French and default to English", () => {
	const permission = messages.message("tickRead");
	assert.equal(en.render(permission), "Read printer status");
	assert.equal(fr.render(permission), "Lire l’état de l’imprimante");
	assert.equal(en("view"), "Dashboard");
	assert.equal(fr("view"), "Tableau de bord");
});

test("every plugin status and error has a distinct translation; firmware values stay raw", () => {
	const values = { ...states, ...errors };
	for (const [expected, raw] of Object.entries(values)) {
		const key = reportKey(values, raw);
		assert.equal(key, expected);
		assert.notEqual(en(key), fr(key));
	}
	assert.equal(reportKey(states, "RUNNING"), undefined);
	assert.equal(reportKey(states, "offline"), undefined);
});

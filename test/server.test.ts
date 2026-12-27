import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { PrinterKind } from "../src/contract.ts";
import { bambulabPlugin } from "../src/plugin.ts";
import { printerServer } from "../src/server.ts";

it("shares a live report with viewers and releases the subscription on shutdown", async () => {
	let report = { state: "IDLE", progress: 0 };
	const listeners = new Set<() => void>();
	const server = printerServer({
		snapshot: () => JSON.stringify(report),
		subscribe: (fn) => {
			listeners.add(fn);
			return () => listeners.delete(fn);
		},
	});
	const root = fileURLToPath(new URL("../", import.meta.url));
	const k = await kindServer({ name: bambulabPlugin.name, root, server }, PrinterKind, context);
	try {
		const ann = await k.person("Ann");
		const printer = await k.thingIn(k.pi);
		await k.role(k.pi, printer, { kind: "person", person: ann.person }, "viewer");
		await k.holding(ann, k.pi, printer, async (ref, ctx) => {
			assert.deepEqual(ref.status?.value, report);
			assert.equal(listeners.size, 1);
			report = { state: "RUNNING", progress: 42 };
			for (const listener of listeners) listener();
			assert.deepEqual(await until(ref.status!, (s) => s.progress === 42, within("report", ctx)), report);
		});
	} finally {
		await k.close();
	}
	assert.equal(listeners.size, 0);
});

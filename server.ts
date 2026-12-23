import { defineFacet, type Static, untilAborted } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { frame } from "./camera.ts";
import { PrinterKind, Status } from "./contract.ts";
import { bambulabPlugin } from "./plugin.ts";
import { snapshot, subscribe } from "./telemetry.ts";

// One local subscription for the server lifetime, even between short-lived agent reads.
const Feed = bambulabPlugin.local("feed", { version: 1, params: {}, members: { status: Status } });

export function printerServer(source: { snapshot(): string; subscribe(listener: () => void): () => void }) {
	return defineFacet((host) => {
		host.serve(Feed, (_params, self) => {
			const read = (): Static<typeof Status> => JSON.parse(source.snapshot());
			const status = self.writable(read());
			self.onLive(async (ctx) => {
				const refresh = () => status.set(read());
				const stop = source.subscribe(refresh);
				try {
					refresh();
					await untilAborted(ctx);
				} finally {
					stop();
				}
			});
			return { status: self.derive([status], ([report]) => report) };
		});
		thingServer(host, PrinterKind, {
			implement: ({ self }) => {
				const feed = self.get(Feed, {});
				return { status: () => feed.status, frame: async () => frame() };
			},
		});
	});
}

export default printerServer({ snapshot, subscribe });

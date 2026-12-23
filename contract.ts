import { admin, arr, type IdOf, method, num, obj, opt, str, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { bambulabPlugin } from "./plugin.ts";

export const Dashboard = bambulabPlugin.view("dashboard");

export const Status = obj({
	state: str(),
	updated: opt(num()),
	progress: opt(num()),
	remaining: opt(num()),
	nozzle: opt(num()),
	bed: opt(num()),
	slots: opt(
		arr(
			obj({
				id: str(),
				type: str(),
				color: str(),
				product: opt(str()),
				filamentId: opt(str()),
				reference: opt(str()),
			}),
		),
	),
	error: opt(str()),
});

export const PrinterKind = bambulabPlugin.thing("printer", {
	version: 1,
	make: { atLeast: admin },
	placeAtLeast: admin,
	state: { status: Status },
	methods: { frame: method(obj({}), str()) },
	ticks: {
		camera: { label: messages.message("camera"), gives: ["frame"], atLeast: admin },
		read: { label: messages.message("tickRead"), gives: ["status"], atLeast: viewer },
	},
});

export const PrinterId = str<IdOf<typeof PrinterKind>>();

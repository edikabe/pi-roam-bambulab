import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MonitoringIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { Dashboard, PrinterKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { PrinterScreen } from "./printer.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, PrinterKind, {
		title: messages.message("kindTitle"),
		icon: MonitoringIcon,
		views: [
			{ id: Dashboard, title: messages.message("view"), area: "main", component: PrinterScreen, read: ["status"] },
		],
	});
	self.contribute(Translations, messages.translations);
});

import { agentTool, defineFacet, obj, Workspace } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { PrinterId, PrinterKind, Status } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingTools(self, PrinterKind, {
		description: "Bambu Lab P2S and AMS: read-only local telemetry.",
		tools: () => [
			defineTool({
				name: "status",
				description: `Reads the latest printer report (printer id from ${agentTool(Workspace.name, "things")}({ kind: "edikabe__bambulab__printer" })). Check state, error and updated (Unix ms) before relying on progress (%), remaining (minutes), nozzle and bed (°C), or AMS slots. Optional product, filamentId (Studio filament_id) and reference (tray_id_name) are reported by the printer, not inferred from color.`,
				parameters: obj({ printer: PrinterId }),
				structuredOutputSchema: Status,
				replay: "safe",
				execute: async ({ printer }, _api, context) =>
					answered(
						await chord(
							async (ctx) => (await getThingWith(PrinterKind, printer, "read", ctx)).status.value,
							context,
						),
					),
			}),
		],
	});
});

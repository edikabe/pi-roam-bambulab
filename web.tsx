import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MonitoringIcon, type ThingViewProps, thingPage, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import { Dashboard, PrinterKind } from "./contract.ts";
import { messages } from "./messages.ts";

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

function metric(value: number | undefined, unit: string) {
	return value === undefined ? "—" : `${value} ${unit}`;
}

function PrinterScreen({ held }: ThingViewProps<typeof PrinterKind, ["status"]>) {
	const { state, updated, progress, remaining, nozzle, bed, slots, error } = held.data.status;
	const { t } = useMessages(messages);
	return (
		<Stack gap="small">
			<Text>
				<strong>Bambu Lab P2S · {state}</strong>
			</Text>
			{held.can.camera && <Camera held={held} />}
			<Text>{updated === undefined ? t("waiting") : `${t("updated")} · ${new Date(updated).toLocaleString()}`}</Text>
			{error && <div role="alert">{error}</div>}
			<Text>
				{t("progress")} · {metric(progress, "%")}
			</Text>
			{progress !== undefined && (
				<progress style={{ width: "100%" }} aria-label={t("progress")} value={progress} max={100} />
			)}
			<Text>
				{t("remaining")} · {metric(remaining, "min")}
			</Text>
			<Text>
				{t("nozzle")} · {metric(nozzle, "°C")}
			</Text>
			<Text>
				{t("bed")} · {metric(bed, "°C")}
			</Text>
			<Text>
				<strong>AMS</strong>
			</Text>
			{slots?.length ? (
				slots.map(({ id, type, color, product, filamentId, reference }) => (
					<div key={id} style={{ display: "flex", alignItems: "center", gap: "0.6em" }}>
						<span
							aria-hidden="true"
							style={{
								width: "1em",
								height: "1em",
								borderRadius: "50%",
								border: "1px solid currentColor",
								backgroundColor: color,
							}}
						/>
						<Text>{[id, product ?? type, reference, filamentId, color].filter(Boolean).join(" · ")}</Text>
					</div>
				))
			) : (
				<Text>{t("empty")}</Text>
			)}
		</Stack>
	);
}
function Camera({ held }: Pick<ThingViewProps<typeof PrinterKind, ["status"]>, "held">) {
	const { t } = useMessages(messages);
	const [active, setActive] = useState(false);
	const [image, setImage] = useState("");
	const [failed, setFailed] = useState(false);
	const action = useAction(held);
	const request = useEffectEvent(async () => {
		const access = held.can.camera;
		if (!access) return "error";
		const answer = await action.overlap((ctx) => access.frame({}, ctx));
		return answer.kind === "done" ? answer.value : "error";
	});
	useEffect(() => {
		if (!active) return;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;
		let failures = 0;
		async function poll() {
			if (cancelled) return;
			if (document.hidden) {
				failures = 0;
				setImage("");
				timer = setTimeout(poll, 1000);
				return;
			}
			const began = performance.now();
			const data = await request().catch(() => "error");
			if (cancelled) return;
			if (data === "error") {
				failures++;
				setFailed(true);
				setImage("");
				timer = setTimeout(poll, Math.min(500 * 2 ** Math.min(failures - 1, 4), 8000));
				return;
			}
			if (!data) {
				timer = setTimeout(poll, 200);
				return;
			}
			failures = 0;
			setFailed(false);
			setImage(data);
			// Include round trip time in the interval; never queue overlapping requests.
			timer = setTimeout(poll, Math.max(0, 1000 / 15 - (performance.now() - began)));
		}
		void poll();
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [active]);
	return (
		<Stack gap="small">
			<Button
				onClick={() => {
					setFailed(false);
					setImage("");
					setActive(!active);
				}}
			>
				{active ? t("hide") : t("show")}
			</Button>
			{failed && <div role="alert">{t("unavailable")}</div>}
			{active &&
				(image ? (
					<img
						alt={t("camera")}
						style={{
							width: "100%",
							borderRadius: 10,
							aspectRatio: "16/9",
							objectFit: "contain",
							background: "#111",
						}}
						src={`data:image/jpeg;base64,${image}`}
					/>
				) : (
					<Text>{t("connecting")}</Text>
				))}
		</Stack>
	);
}

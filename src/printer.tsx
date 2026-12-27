import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { PrinterKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { errors, reportKey, states, unknownFilament } from "./report-values.ts";

function formats(locale = "en") {
	return {
		date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }),
		percent: new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 3 }),
		minutes: new Intl.NumberFormat(locale, { style: "unit", unit: "minute" }),
		temperature: new Intl.NumberFormat(locale, { style: "unit", unit: "celsius" }),
	};
}

export function PrinterScreen({ held }: ThingViewProps<typeof PrinterKind, ["status"]>) {
	const { state, updated, progress, remaining, nozzle, bed, slots, error } = held.data.status;
	const { t, locale } = useMessages(messages);
	const format = useMemo(() => formats(locale), [locale]);
	const percentage = progress === undefined ? undefined : format.percent.format(progress / 100);
	const stateKey = reportKey(states, state);
	const errorKey = error && reportKey(errors, error);
	return (
		<Stack gap="small">
			<Text>
				<strong>
					{t("kindTitle")} · {stateKey ? t(stateKey) : state}
				</strong>
			</Text>
			{held.can.camera && <Camera held={held} />}
			<Text>{updated === undefined ? t("waiting") : `${t("updated")} · ${format.date.format(updated)}`}</Text>
			{error && <div role="alert">{errorKey ? t(errorKey) : error}</div>}
			<Text>
				{t("progress")} · {percentage ?? "—"}
			</Text>
			{progress !== undefined && (
				<progress
					style={{ width: "100%" }}
					aria-label={t("progress")}
					aria-valuetext={percentage}
					value={progress}
					max={100}
				/>
			)}
			<Text>
				{t("remaining")} · {remaining === undefined ? "—" : format.minutes.format(remaining)}
			</Text>
			<Text>
				{t("nozzle")} · {nozzle === undefined ? "—" : format.temperature.format(nozzle)}
			</Text>
			<Text>
				{t("bed")} · {bed === undefined ? "—" : format.temperature.format(bed)}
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
						<Text>
							{[
								id,
								product ?? (type === unknownFilament ? t("unknownFilament") : type),
								reference,
								filamentId,
								color,
							]
								.filter(Boolean)
								.join(" · ")}
						</Text>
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

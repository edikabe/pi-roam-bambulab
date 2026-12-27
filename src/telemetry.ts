import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { isIPv4 } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { connect } from "node:tls";
import { promisify } from "node:util";
import type { MqttClient } from "mqtt";
import mqttCore from "mqtt/lib/client";
import { ca } from "./ca.ts";
import { errors, states, unknownFilament } from "./report-values.ts";

type Slot = { id: string; type: string; color: string; product?: string; filamentId?: string; reference?: string };
function label(value: unknown, pattern: RegExp) {
	const text = typeof value === "string" ? value.trim() : "";
	return pattern.test(text) ? text : undefined;
}
export type Status = {
	state: string;
	updated?: number;
	progress?: number;
	remaining?: number;
	nozzle?: number;
	bed?: number;
	slots?: Slot[];
	error?: string;
};
function record(v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === "object" && !Array.isArray(v);
}
function index(v: unknown) {
	return typeof v === "number" || typeof v === "string"
		? /^\d{1,2}$/.test(String(v))
			? Number(v)
			: undefined
		: undefined;
}
function slots(previous: Slot[], ams: unknown) {
	if (!record(ams) || !Array.isArray(ams.ams)) return undefined;
	if (!ams.ams.length) return [];
	const byId = new Map(previous.map((s) => [s.id, s]));
	for (const unit of ams.ams) {
		if (!record(unit) || !Array.isArray(unit.tray)) continue;
		const u = index(unit.id);
		if (u === undefined) continue;
		for (const tray of unit.tray) {
			if (!record(tray)) continue;
			const t = index(tray.id);
			if (t === undefined || t > 3) continue;
			const id = `${u + 1}.${t + 1}`;
			const type = typeof tray.tray_type === "string" ? tray.tray_type.trim().slice(0, 32) : "";
			const color =
				typeof tray.tray_color === "string" && /^[\da-f]{6}([\da-f]{2})?$/i.test(tray.tray_color)
					? `#${tray.tray_color.slice(0, 6)}`
					: "";
			const product = label(tray.tray_sub_brands, /^[\p{L}\p{N} .+_()/-]{1,64}$/u);
			const filamentId = label(tray.tray_info_idx, /^[A-Za-z0-9_-]{1,32}$/);
			const reference = label(tray.tray_id_name, /^[A-Za-z0-9_-]{1,32}$/);
			byId.set(id, { id, type: type || unknownFilament, color, product, filamentId, reference });
		}
	}
	return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}
export function reduceReport(old: Status, msg: unknown, now = Date.now()): Status {
	if (!record(msg) || !record(msg.print) || msg.print.command !== "push_status") return old;
	const p = msg.print;
	const next = { ...old, updated: now, error: undefined };
	if (typeof p.gcode_state === "string") next.state = p.gcode_state.slice(0, 40);
	else if (!old.updated) next.state = states.connected;
	for (const [key, field, max] of [
		["progress", "mc_percent", 100],
		["remaining", "mc_remaining_time", 100000],
		["nozzle", "nozzle_temper", 400],
		["bed", "bed_temper", 180],
	] as const) {
		const value = p[field];
		if (typeof value === "number" && value >= 0 && value <= max) next[key] = value;
	}
	next.slots = slots(old.slots ?? [], p.ams) ?? old.slots;
	return next;
}
let current: Status = { state: states.pending };
const listeners = new Set<() => void>();
export function snapshot() {
	return JSON.stringify(current);
}
function emit(s: Status) {
	current = s;
	for (const listener of listeners) listener();
}
let client: MqttClient | undefined;
let epoch = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
function later(fn: () => void, delay: number) {
	clearTimeout(timer);
	timer = setTimeout(fn, delay);
	timer.unref();
}
export async function credentials() {
	const dir = join(homedir(), "Library/Application Support/pi-roam-bambulab");
	const { host, serial } = JSON.parse(await readFile(join(dir, "printer.json"), "utf8"));
	if (
		typeof host !== "string" ||
		!isIPv4(host) ||
		!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
		typeof serial !== "string" ||
		!/^[a-zA-Z0-9]{10,24}$/.test(serial)
	)
		throw Error();

	const { stdout } = await promisify(execFile)(
		"/usr/bin/security",
		["find-generic-password", "-s", "edikabe.bambulab", "-a", serial, "-w"],
		{ timeout: 30000 },
	);
	if (!stdout.trim()) throw Error();
	return { host: String(host), serial: String(serial), password: stdout.trim() };
}
async function start(id: number) {
	let stage = errors.configuration;
	try {
		const { host, serial, password } = await credentials();
		if (id !== epoch) return;
		stage = errors.mqtt;
		const options = {
			host,
			port: 8883,
			protocol: "mqtts" as const,
			username: "bblp",
			password,
			servername: serial,
			ca,
			minVersion: "TLSv1.2" as const,
			maxVersion: "TLSv1.2" as const,
			rejectUnauthorized: true,
			connectTimeout: 10000,
			reconnectPeriod: 15000,
			resubscribe: false,
		};
		const c = new mqttCore.default(
			() =>
				connect({
					host,
					port: 8883,
					servername: serial,
					ca,
					minVersion: "TLSv1.2",
					maxVersion: "TLSv1.2",
					rejectUnauthorized: true,
				}),
			options,
		);
		client = c;
		const topic = `device/${serial}/report`;
		c.on("connect", () => {
			if (id !== epoch) return;
			emit({ state: states.waitingTelemetry });
			c.subscribe(topic, (err, grants) => {
				if (id === epoch && (err || grants?.[0]?.qos === 128))
					emit({ state: states.offline, error: errors.subscription });
			});
		});
		c.on("error", () => {
			if (id === epoch) emit({ state: states.offline, error: errors.network });
		});
		c.on("close", () => {
			if (id === epoch) {
				clearTimeout(timer);
				emit({ state: states.offline, error: current.error });
			}
		});
		c.on("message", (name, buf) => {
			if (id !== epoch || name !== topic || buf.length > 1048576) return;
			let msg: unknown;
			try {
				msg = JSON.parse(buf.toString());
			} catch {
				return;
			}
			const next = reduceReport(current, msg);
			if (next === current) return;
			emit(next);
			later(() => {
				if (id === epoch) emit({ state: states.stale });
			}, 90000);
		});
	} catch {
		if (id !== epoch) return;
		emit({ state: states.setup, error: stage });
		if (stage === errors.configuration) later(() => void start(id), 30000);
	}
}
export function subscribe(fn: () => void) {
	listeners.add(fn);
	if (listeners.size === 1) void start(++epoch);
	return () => {
		if (!listeners.delete(fn) || listeners.size) return;
		epoch++;
		clearTimeout(timer);
		client?.end(true);
		client = undefined;
		current = { state: states.pending };
	};
}

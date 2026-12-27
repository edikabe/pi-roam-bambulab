import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createServer, type Socket } from "node:net";
import { connect } from "node:tls";
import { ca } from "./ca.ts";
import { credentials } from "./telemetry.ts";

// One local decoder, kept alive only by active dashboard requests.
export async function stream(onFrame: (jpeg: string) => void, onClose: () => void) {
	const { host, serial, password } = await credentials();
	if (!/^[a-zA-Z0-9]{8}$/.test(password)) throw Error();
	const token = randomUUID();
	let peer: Socket | undefined, remote: Socket | undefined;
	const relay = createServer((socket) => {
		if (peer) {
			socket.destroy();
			return;
		}
		peer = socket;
		relay.close();
		socket.on("error", stop);
		socket.on("close", stop);
		let prefix = "";
		socket.setTimeout(5000, stop);
		socket.on("data", function first(chunk: Buffer) {
			prefix += chunk.toString("latin1");
			if (prefix.length > 8192) return stop();
			if (!prefix.includes("\r\n\r\n")) return;

			if (!prefix.includes(`User-Agent: ${token}\r\n`)) return stop();
			socket.setTimeout(0);
			socket.off("data", first);
			socket.pause();
			const tls = connect({ host, port: 322, ca, servername: serial, rejectUnauthorized: true }, () => {
				const md5 = (s: string) => createHash("md5").update(s).digest("hex");
				const send = (d: string) => {
					const request = d.replaceAll(`rtsp://127.0.0.1:${port}`, `rtsps://${host}:322`);
					const [method, uri] = request.split(" ");
					const realm = request.match(/realm="([^"]+)"/)?.[1],
						nonce = request.match(/nonce="([^"]+)"/)?.[1];
					if (!realm || !nonce) return tls.write(request, "latin1");
					const digest = md5(`${md5(`bblp:${realm}:${password}`)}:${nonce}:${md5(`${method}:${uri}`)}`);
					return tls.write(
						request.replace(/uri="[^"]*"/, `uri="${uri}"`).replace(/response="[^"]*"/, `response="${digest}"`),
						"latin1",
					);
				};
				// Interleaved RTCP and RTSP headers can span multiple TCP packets.
				let input = "";
				function receive(chunk: string) {
					input += chunk;
					if (input.length > 131072) return stop();
					while (input.length) {
						if (input[0] === "$") {
							if (input.length < 4) return;
							const size = 4 + input.charCodeAt(2) * 256 + input.charCodeAt(3);
							if (input.length < size) return;
							tls.write(input.slice(0, size), "latin1");
							input = input.slice(size);
							continue;
						}
						const end = input.indexOf("\r\n\r\n");
						if (end < 0) return;
						send(input.slice(0, end + 4));
						input = input.slice(end + 4);
					}
				}
				receive(prefix);
				socket.on("data", (b) => receive(b.toString("latin1")));
				socket.resume();
				tls.pipe(socket);
			});
			remote = tls;
			tls.on("error", stop);
			tls.on("close", stop);
		});
	});
	await new Promise<void>((resolve, reject) => {
		relay.once("error", reject);
		relay.listen(0, "127.0.0.1", resolve);
	});
	const address = relay.address();
	if (!address || typeof address === "string") throw Error();
	const port = address.port;
	const proc = spawn(
		"/opt/homebrew/bin/ffmpeg",
		[
			"-v",
			"error",
			"-hide_banner",
			"-protocol_whitelist",
			"rtp,tcp,rtsp",
			"-rtsp_transport",
			"tcp",
			"-user_agent",
			token,
			"-analyzeduration",
			"500000",
			"-probesize",
			"1000000",
			// Frame threading queues video on both sides of the filter. Keep one frame in flight.
			"-threads",
			"1",
			"-i",
			`rtsp://bblp:local@127.0.0.1:${port}/streaming/live/1`,
			"-an",
			"-vf",
			// The P2S repeats timestamps. Give each selected frame a unique PTS or MJPEG exits.
			"select=not(mod(n\\,2)),scale=800:-2,setpts=N/(15*TB)",
			"-fps_mode",
			"passthrough",
			"-threads:v",
			"1",
			"-q:v",
			"6",
			"-f",
			"mjpeg",
			"pipe:1",
		],
		{ stdio: ["ignore", "pipe", "ignore"] },
	);
	let closed = false;
	function stop() {
		if (closed) return;
		closed = true;
		relay.close();
		peer?.destroy();
		remote?.destroy();
		proc.kill("SIGKILL");
		onClose();
	}
	proc.on("error", stop);
	proc.on("exit", stop);
	let pending = Buffer.alloc(0);
	proc.stdout.on("data", (chunk: Buffer) => {
		pending = Buffer.concat([pending, chunk]);
		if (pending.length > 1000000) return stop();
		let end = pending.indexOf("\xff\xd9", 0, "latin1");
		while (end >= 0) {
			onFrame(pending.subarray(0, end + 2).toString("base64"));
			pending = pending.subarray(end + 2);
			end = pending.indexOf("\xff\xd9", 0, "latin1");
		}
	});
	return stop;
}
let decoder: Promise<() => void> | undefined;
let last = "",
	received = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
export async function frame() {
	if (!decoder) {
		const clear = () => {
			last = "";
			received = 0;
			decoder = undefined;
			clearTimeout(idle);
		};
		const opened = Date.now();
		decoder = stream((jpeg) => {
			last = jpeg;
			received = Date.now();
		}, clear)
			.then((stop) => {
				if (!received) received = opened;
				return stop;
			})
			.catch(() => {
				clear();
				return () => {};
			});
	}
	const stop = await decoder;
	if (!decoder) return "error";
	clearTimeout(idle);
	idle = setTimeout(stop, 5000);
	if (received && Date.now() - received > (last ? 7000 : 15000)) {
		stop();
		return "error";
	}
	return last;
}

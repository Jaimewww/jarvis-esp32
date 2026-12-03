// Tests for pc_pointer (T15, D20 stage c): move, click and scroll through jarvis-input.
//
//   node --test host/gentle-dot/tests/*.test.ts   (Node 24+: strips TS types)
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { type Server, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import {
	MAX_POINTER_MOVE_PX,
	MAX_SCROLL_AMOUNT,
	POINTER_ACTIONS,
	POINTER_BUTTONS,
	SCROLL_DIRECTIONS,
	TOOLS_HINT,
	buildRequest,
	requestHelper,
} from "../extensions/pc-control-core.ts";

describe("buildRequest pc_pointer", () => {
	it("the closed sets match the helper's", () => {
		assert.deepEqual([...POINTER_ACTIONS], ["move", "click", "scroll"]);
		assert.deepEqual([...POINTER_BUTTONS], ["left", "right", "middle"]);
		assert.deepEqual([...SCROLL_DIRECTIONS], ["up", "down"]);
		assert.equal(MAX_POINTER_MOVE_PX, 4000);
		assert.equal(MAX_SCROLL_AMOUNT, 10);
	});
	it("move → pointer move with dx and dy (a missing axis is 0)", () => {
		assert.deepEqual(buildRequest("pc_pointer", { action: "move", dx: 300, dy: -120 }), {
			op: "pointer",
			action: "move",
			dx: 300,
			dy: -120,
		});
		assert.deepEqual(buildRequest("pc_pointer", { action: "move", dy: 40 }), { op: "pointer", action: "move", dx: 0, dy: 40 });
		assert.deepEqual(buildRequest("pc_pointer", { action: "move", dx: -4000, dy: 4000 }), {
			op: "pointer",
			action: "move",
			dx: -4000,
			dy: 4000,
		});
	});
	it("click → pointer click, left by default", () => {
		assert.deepEqual(buildRequest("pc_pointer", { action: "click" }), { op: "pointer", action: "click", button: "left" });
		for (const button of ["left", "right", "middle"])
			assert.deepEqual(buildRequest("pc_pointer", { action: "click", button }), { op: "pointer", action: "click", button });
	});
	it("scroll → pointer scroll with direction and amount (default 3)", () => {
		assert.deepEqual(buildRequest("pc_pointer", { action: "scroll", direction: "down" }), {
			op: "pointer",
			action: "scroll",
			direction: "down",
			amount: 3,
		});
		assert.deepEqual(buildRequest("pc_pointer", { action: "scroll", direction: "up", amount: 10 }), {
			op: "pointer",
			action: "scroll",
			direction: "up",
			amount: 10,
		});
	});
	it("sends only the fields of the action", () => {
		assert.deepEqual(buildRequest("pc_pointer", { action: "click", dx: 5, direction: "up" }), {
			op: "pointer",
			action: "click",
			button: "left",
		});
	});
	it("rejects invalid input before calling the helper", () => {
		const bad: Record<string, unknown>[] = [
			{},
			{ action: "drag" },
			{ action: "MOVE", dx: 1 },
			{ action: 3 },
			{ action: "move" },
			{ action: "move", dx: 0, dy: 0 },
			{ action: "move", dx: 1.5 },
			{ action: "move", dx: "10" },
			{ action: "move", dx: 4001 },
			{ action: "move", dy: -4001 },
			{ action: "move", dx: Number.NaN },
			{ action: "move", dx: true },
			{ action: "click", button: "Left" },
			{ action: "click", button: "back" },
			{ action: "click", button: 1 },
			{ action: "scroll" },
			{ action: "scroll", direction: "left" },
			{ action: "scroll", direction: "down", amount: 0 },
			{ action: "scroll", direction: "down", amount: 11 },
			{ action: "scroll", direction: "down", amount: 2.5 },
		];
		for (const params of bad) assert.throws(() => buildRequest("pc_pointer", params), undefined, JSON.stringify(params));
	});
});

describe("pc_pointer tool declaration", () => {
	const src = readFileSync(new URL("../extensions/pc-control.ts", import.meta.url), "utf8");
	const start = src.indexOf('name: "pc_pointer"');
	const block = start >= 0 ? src.slice(start, src.indexOf("registerTool", start)) : "";

	it("is registered with enums built from the closed sets", () => {
		assert.ok(start >= 0, "pc_pointer is registered");
		assert.match(block, /StringEnum\(POINTER_ACTIONS/);
		assert.match(block, /StringEnum\(POINTER_BUTTONS/);
		assert.match(block, /StringEnum\(SCROLL_DIRECTIONS/);
	});
	it("is for explicit cursor orders, and clicks hit the window under the pointer", () => {
		assert.match(block, /explicit/i);
		assert.match(block, /"clic"/);
		assert.match(block, /"bajá"/);
		assert.match(block, /"mové a la derecha"/);
		assert.match(block, /window under the pointer/);
		assert.match(block, /\/control on/);
	});
	it("TOOLS_HINT names it", () => {
		assert.match(TOOLS_HINT, /pc_pointer/);
	});
});

describe("pc_pointer against a fake agent.sock", () => {
	let dir: string;
	let sockPath: string;
	let server: Server;
	let received: string[];
	let reply: string;

	before(async () => {
		dir = mkdtempSync(join(tmpdir(), "pcpointer-"));
		sockPath = join(dir, "agent.sock");
		server = createServer((sock) => {
			let buf = "";
			sock.on("data", (chunk) => {
				buf += chunk.toString("utf8");
				const nl = buf.indexOf("\n");
				if (nl >= 0) {
					received.push(buf.slice(0, nl));
					sock.write(`${reply}\n`);
				}
			});
			sock.on("error", () => {});
		});
		await new Promise<void>((r) => server.listen(sockPath, r));
	});
	after(async () => {
		await new Promise<void>((r) => server.close(() => r()));
		rmSync(dir, { recursive: true, force: true });
	});

	it("sends one pointer line", async () => {
		received = [];
		reply = '{"ok":true}';
		const req = buildRequest("pc_pointer", { action: "scroll", direction: "down" });
		assert.deepEqual(await requestHelper(sockPath, req, { timeoutMs: 2000 }), { ok: true });
		assert.deepEqual(received.map((l) => JSON.parse(l)), [{ op: "pointer", action: "scroll", direction: "down", amount: 3 }]);
	});
	it("the OFF and blocked-click refusals come back verbatim", async () => {
		for (const error of [
			"Control de la PC apagado. Pídele al usuario que ejecute /control on en la TUI de Jarvis.",
			"La ventana enfocada (\"foot\": \"jarvis\") es una terminal y está en la lista de bloqueo. No se hace clic.",
		]) {
			received = [];
			reply = JSON.stringify({ ok: false, error });
			await assert.rejects(requestHelper(sockPath, buildRequest("pc_pointer", { action: "click" }), { timeoutMs: 2000 }), {
				message: error,
			});
			assert.deepEqual(received.map((l) => JSON.parse(l)), [{ op: "pointer", action: "click", button: "left" }]);
		}
	});
});

import { afterEach, describe, expect, test } from "bun:test";
import * as iroh from "@number0/iroh";
import { irohProber, type Prober } from "../src/probe.ts";
import { endpointIdFromKey, type StatusResponder, startStatusResponder } from "../status/platform-status.ts";

const hex = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
const quiet = () => {};

/** The real iroh, bound to 127.0.0.1 with no relays: the tests need no network. */
const sockets = new Map<string, string[]>();
const localIroh = async () => ({
  ...iroh,
  Endpoint: {
    bind: async (options: Record<string, unknown>) => {
      const ep = await iroh.Endpoint.bind({ ...options, bindAddr: "127.0.0.1:0" }, iroh.RelayMode.disabled());
      sockets.set(ep.id().toString(), ep.boundSockets());
      return ep;
    },
  },
});

const open: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((x) => x.close()));
});

function responder(
  env: Record<string, string | undefined>,
  extra: Partial<Parameters<typeof startStatusResponder>[0]> = {},
) {
  const r = startStatusResponder({
    product: "sand",
    version: "0.19.3",
    env,
    log: quiet,
    loadIroh: localIroh,
    ...extra,
  });
  open.push(r);
  return r;
}

async function prober(key: string, timeoutMs = 3000): Promise<Prober> {
  const p = await irohProber({
    key,
    timeoutMs,
    cacheMs: 0,
    loadIroh: async () => iroh,
    local: { bindAddr: "127.0.0.1:0", addresses: (id) => sockets.get(id) ?? ["127.0.0.1:9"] },
  });
  open.push(p);
  return p;
}

describe("the responder is optional", () => {
  test("off without configuration, and never throws", async () => {
    const r = responder({});
    await r.ready;
    expect(r.state).toBe("off");
    expect(r.reason).toContain("PLATFORM_STATUS_KEY");
  });

  test("off with a bad key or without dashboard IDs", async () => {
    const bad = responder({ PLATFORM_STATUS_KEY: "nope", PLATFORM_DASHBOARD_IDS: "x" });
    const noIds = responder({ PLATFORM_STATUS_KEY: hex() });
    await Promise.all([bad.ready, noIds.ready]);
    expect(bad.state).toBe("off");
    expect(noIds.state).toBe("off");
    expect(noIds.reason).toContain("PLATFORM_DASHBOARD_IDS");
  });

  test("off when iroh is not installed", async () => {
    const r = responder(
      { PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: hex() },
      { loadIroh: () => import("@number0/does-not-exist" as string) },
    );
    await r.ready;
    expect(r.state).toBe("off");
    expect(r.reason).toContain("cannot load");
  });

  test("failed (not thrown) when the endpoint cannot bind, and a throwing logger does no harm", async () => {
    const r = responder(
      { PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: hex() },
      {
        loadIroh: async () => ({ ...iroh, Endpoint: { bind: async () => Promise.reject(new Error("no sockets")) } }),
        log: () => {
          throw new Error("broken logger");
        },
      },
    );
    await r.ready;
    expect(r.state).toBe("failed");
    expect(r.reason).toBe("no sockets");
  });
});

test("the endpoint ID from a key is iroh's", async () => {
  const key = hex();
  expect(await endpointIdFromKey(key)).toBe(
    iroh.SecretKey.fromBytes([...Buffer.from(key, "hex")])
      .public()
      .toString(),
  );
});

describe("over iroh", () => {
  test("the dashboard gets the status and the checks", async () => {
    const dashKey = hex();
    const dash = await prober(dashKey);
    expect(dash.off).toBeNull();
    const r = responder(
      { PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: dash.endpointId! },
      {
        api: 1,
        requires: { switchboard: { version: ">=0.7.0", api: 1 } },
        checks: () => [
          { name: "store", state: "ok" },
          { name: "dependency:switchboard", state: "warn", detail: "last call failed 2 min ago" },
        ],
      },
    );
    await r.ready;
    expect(r.state).toBe("on");
    const probe = await dash.probe(r.endpointId!, "sand");
    expect(probe.state).toBe("awake");
    if (probe.state !== "awake") return;
    expect(probe.reply.version).toBe("0.19.3");
    expect(probe.reply.requires).toEqual({ switchboard: { version: ">=0.7.0", api: 1 } });
    expect(probe.reply.checks.map((c) => c.state)).toEqual(["ok", "warn"]);
  });

  test("a check that throws or hangs becomes a failed check", async () => {
    const dash = await prober(hex());
    const r = responder(
      { PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: dash.endpointId! },
      {
        checks: () => {
          throw new Error("store is locked");
        },
      },
    );
    await r.ready;
    const probe = await dash.probe(r.endpointId!, "sand");
    expect(probe.state === "awake" && probe.reply.checks).toEqual([
      { name: "checks", state: "fail", detail: "store is locked" },
    ]);
  });

  test("a caller that is not in PLATFORM_DASHBOARD_IDS gets nothing", async () => {
    const dash = await prober(hex(), 1500);
    const r = responder({ PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: hex() });
    await r.ready;
    const probe = await dash.probe(r.endpointId!, "sand");
    expect(probe.state).not.toBe("awake");
  });

  test("a product that is not running is asleep after the timeout", async () => {
    const dash = await prober(hex(), 800);
    const started = Date.now();
    const probe = await dash.probe(await endpointIdFromKey(hex()), "sand");
    expect(probe.state).toBe("asleep");
    expect(Date.now() - started).toBeLessThan(3000);
  });

  test("the reply must come from the registered product", async () => {
    const dash = await prober(hex());
    const r = responder({ PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: dash.endpointId! });
    await r.ready;
    const probe = await dash.probe(r.endpointId!, "switchboard");
    expect(probe.state).toBe("unknown");
    expect(probe.state === "unknown" && probe.detail).toContain('answers as "sand"');
  });

  test("close() stops the responder; the dashboard then sees it asleep", async () => {
    const dash = await prober(hex(), 800);
    const r: StatusResponder = responder({ PLATFORM_STATUS_KEY: hex(), PLATFORM_DASHBOARD_IDS: dash.endpointId! });
    await r.ready;
    const id = r.endpointId!;
    await r.close();
    expect(r.state).toBe("closed");
    expect((await dash.probe(id, "sand")).state).not.toBe("awake");
  });
});

test("the prober is off, not broken, when iroh cannot load", async () => {
  const p = await irohProber({ key: hex(), loadIroh: () => Promise.reject(new Error("no native module")) });
  expect(p.off).toContain("no native module");
  expect((await p.probe(hex(), "sand")).state).toBe("unknown");
});

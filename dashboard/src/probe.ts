/**
 * The live status of the products, over iroh (protocol `platform/status/1`, ADR 0009).
 *
 * The dashboard dials a product only while someone looks at the dashboard. A product that has scaled to zero has
 * no iroh endpoint, so the dial fails after the timeout and the product shows as "asleep": nothing wakes it.
 * Results are kept for a short time, so a reload does not dial again.
 *
 * Iroh is optional here too: when the package cannot load or the endpoint cannot bind, the dashboard works
 * without live status.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  type Check,
  type IrohEndpoint,
  type IrohModule,
  MAX_MESSAGE,
  STATUS_ALPN,
  type StatusReply,
} from "../status/platform-status.ts";

export type Probe =
  | { state: "awake"; reply: StatusReply; ms: number; at: string }
  | { state: "asleep"; detail: string; at: string }
  | { state: "unknown"; detail: string; at: string };

export interface Prober {
  /** The dashboard's endpoint ID (hex): the products put it in PLATFORM_DASHBOARD_IDS. Null when off. */
  readonly endpointId: string | null;
  /** Why the prober is off; null when it is on. */
  readonly off: string | null;
  probe(endpointId: string | undefined, product: string): Promise<Probe>;
  close(): Promise<void>;
}

export interface IrohProberOptions {
  /** The secret key, 64 hex characters. */
  key: string;
  timeoutMs?: number;
  cacheMs?: number;
  /** Default: `import("@number0/iroh")`. */
  loadIroh?: () => Promise<unknown>;
  /** Tests: bind to this address and use no relays, and dial these addresses. */
  local?: { bindAddr: string; addresses: (endpointId: string) => string[] };
}

export function offProber(reason: string): Prober {
  return {
    endpointId: null,
    off: reason,
    probe: async () => ({ state: "unknown", detail: `live status is off: ${reason}`, at: new Date().toISOString() }),
    close: async () => {},
  };
}

/** Binds the dashboard's endpoint. Never throws: when iroh is not there, the prober is off. */
export async function irohProber(options: IrohProberOptions): Promise<Prober> {
  let iroh: IrohModule;
  let endpoint: IrohEndpoint;
  try {
    const name = "@number0/iroh";
    iroh = (await (options.loadIroh ?? (() => import(name)))()) as IrohModule;
    const relay = options.local
      ? (iroh as unknown as { RelayMode: { disabled(): unknown } }).RelayMode.disabled()
      : undefined;
    endpoint = await iroh.Endpoint.bind(
      {
        secretKey: [...Buffer.from(options.key, "hex")],
        ...(options.local ? { bindAddr: options.local.bindAddr } : {}),
      },
      relay,
    );
  } catch (error) {
    return offProber(`iroh is not available (${firstLine(error)})`);
  }

  const timeoutMs = options.timeoutMs ?? 5000;
  const cacheMs = options.cacheMs ?? 15_000;
  const cache = new Map<string, { until: number; result: Promise<Probe> }>();
  const alpn = [...Buffer.from(STATUS_ALPN, "utf8")];

  const dial = async (id: string, product: string): Promise<Probe> => {
    const at = new Date().toISOString();
    const started = performance.now();
    let connection: Awaited<ReturnType<IrohEndpoint["connect"]>> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const work = (async () => {
      let remote: unknown;
      try {
        remote = iroh.EndpointId.fromString(id);
      } catch {
        throw new Error("the registered endpoint ID is not an iroh public key");
      }
      const address = new iroh.EndpointAddr(remote, null, options.local?.addresses(id) ?? null);
      connection = await endpoint.connect(address, alpn);
      const stream = await connection.openBi();
      await stream.send.writeAll([...Buffer.from(JSON.stringify({ protocol: 1 }))]);
      await stream.send.finish();
      return parseStatusReply(
        JSON.parse(Buffer.from(await stream.recv.readToEnd(MAX_MESSAGE)).toString("utf8")),
        product,
      );
    })();
    work.catch(() => {}); // the race below may leave it behind
    try {
      const reply = await Promise.race([
        work,
        new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Timeout()), timeoutMs))),
      ]);
      return { state: "awake", reply, ms: Math.round(performance.now() - started), at };
    } catch (error) {
      if (error instanceof Timeout)
        return { state: "asleep", detail: `no answer in ${timeoutMs / 1000} s (scaled to zero, or down)`, at };
      return { state: "unknown", detail: firstLine(error), at };
    } finally {
      clearTimeout(timer);
      try {
        connection?.close(0n, []);
      } catch {
        // already closed
      }
    }
  };

  return {
    endpointId: endpoint.id().toString(),
    off: null,
    probe(id, product) {
      if (!id)
        return Promise.resolve({
          state: "unknown",
          detail: "no status endpoint registered",
          at: new Date().toISOString(),
        });
      const key = `${product}/${id.toLowerCase()}`;
      const hit = cache.get(key);
      if (hit && hit.until > Date.now()) return hit.result;
      const result = dial(id.toLowerCase(), product);
      cache.set(key, { until: Date.now() + cacheMs, result });
      return result;
    },
    async close() {
      await endpoint.close().catch(() => {});
    },
  };
}

class Timeout extends Error {}

const CHECK_STATES: readonly string[] = ["ok", "warn", "fail"];
const MAX_CHECKS = 64;

/**
 * Checks a status reply against the schema of platform/status/1 and keeps only the known fields. A reply comes from
 * another service, so the dashboard trusts none of it: anything else is an error, and the product shows "no status".
 */
export function parseStatusReply(value: unknown, product: string): StatusReply {
  const fail = (what: string): never => {
    throw new Error(`the reply is not platform/status/1: ${what}`);
  };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  const text = (v: unknown, what: string, max = 200): string =>
    typeof v === "string" && v.length <= max ? v : fail(what);
  const optionalText = (v: unknown, what: string, max = 500) => (v === undefined ? undefined : text(v, what, max));
  const optionalInt = (v: unknown, what: string) =>
    v === undefined ? undefined : Number.isInteger(v) && (v as number) >= 0 ? (v as number) : fail(what);
  const date = (v: unknown, what: string) =>
    Number.isFinite(Date.parse(text(v, what, 64))) ? (v as string) : fail(what);

  if (!isObject(value) || value.protocol !== 1) fail("protocol");
  const reply = value as Record<string, unknown>;
  if (reply.product !== product) throw new Error(`the endpoint answers as "${String(reply.product).slice(0, 64)}"`);
  let requires: StatusReply["requires"];
  if (reply.requires !== undefined) {
    if (!isObject(reply.requires)) fail("requires");
    requires = {};
    for (const [name, need] of Object.entries(reply.requires as Record<string, unknown>)) {
      if (!isObject(need)) fail(`requires.${name}`);
      const n = need as Record<string, unknown>;
      const api = optionalInt(n.api, `requires.${name}.api`);
      requires[text(name, "requires", 64)] = {
        version: text(n.version, `requires.${name}.version`),
        ...(api === undefined ? {} : { api }),
      };
    }
  }
  if (!Array.isArray(reply.checks) || reply.checks.length > MAX_CHECKS) fail("checks");
  const checks: Check[] = (reply.checks as unknown[]).map((c, index) => {
    if (!isObject(c)) fail(`checks[${index}]`);
    const raw = c as Record<string, unknown>;
    if (typeof raw.state !== "string" || !CHECK_STATES.includes(raw.state)) fail(`checks[${index}].state`);
    const detail = optionalText(raw.detail, `checks[${index}].detail`);
    const at = raw.at === undefined ? undefined : date(raw.at, `checks[${index}].at`);
    return {
      name: text(raw.name, `checks[${index}].name`),
      state: raw.state as Check["state"],
      ...(detail === undefined ? {} : { detail }),
      ...(at === undefined ? {} : { at }),
    };
  });
  const api = optionalInt(reply.api, "api");
  return {
    protocol: 1,
    product,
    version: text(reply.version, "version", 64),
    ...(api === undefined ? {} : { api }),
    ...(requires === undefined ? {} : { requires }),
    startedAt: date(reply.startedAt, "startedAt"),
    checks,
  };
}

/** The dashboard's key: PLATFORM_DASHBOARD_KEY, or a key file that is made if it does not exist. */
export function dashboardKey(env: Record<string, string | undefined>): string | null {
  const value = env.PLATFORM_DASHBOARD_KEY?.trim().toLowerCase();
  if (value) return /^[0-9a-f]{64}$/.test(value) ? value : null;
  const file = env.PLATFORM_DASHBOARD_KEY_FILE;
  if (!file) return null;
  if (!existsSync(file)) writeFileSync(file, `${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });
  const key = readFileSync(file, "utf8").trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(key) ? key : null;
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split("\n")[0]!.slice(0, 300);
}

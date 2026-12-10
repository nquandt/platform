/**
 * The platform dashboard (ADR 0009). `bun src/main.ts`
 *
 * Environment:
 * - PORT (default 8080)
 * - PLATFORM_DB: the SQLite file (default ./dashboard.db). PLATFORM_DB_JOURNAL: "wal" (default) or "delete" (SMB).
 * - PLATFORM_VERSION: the deployed version (the image tag; default: package.json).
 * - PLATFORM_TENANT_ID, PLATFORM_CLIENT_ID: the dashboard's Entra app. PLATFORM_AUDIENCE: its app ID URI
 *   (default api://<client ID>).
 * - PLATFORM_REGISTRARS: JSON, deploy app ID → product, for example {"<app ID of agentplane-deploy>":"agentplane"}.
 * - PLATFORM_DEV_AUTH=1: no Entra (see auth.ts). Only for a local computer.
 * - PLATFORM_DASHBOARD_KEY (64 hex) or PLATFORM_DASHBOARD_KEY_FILE (made if missing): the iroh key. Neither: no
 *   live status.
 * - PLATFORM_PROBE_TIMEOUT_MS (default 5000).
 */
import pkg from "../package.json" with { type: "json" };
import { createApp } from "./app.ts";
import { devAuth, entraAuth, type Auth } from "./auth.ts";
import { dashboardKey, irohProber, offProber } from "./probe.ts";
import { Store } from "./store.ts";

const env = process.env;

function authFromEnv(): Auth {
  if (env.PLATFORM_DEV_AUTH === "1") {
    console.warn("dashboard: PLATFORM_DEV_AUTH=1: no sign-in. Only for a local computer.");
    return devAuth();
  }
  const tenantId = env.PLATFORM_TENANT_ID;
  const clientId = env.PLATFORM_CLIENT_ID;
  if (!tenantId || !clientId) throw new Error("set PLATFORM_TENANT_ID and PLATFORM_CLIENT_ID, or PLATFORM_DEV_AUTH=1");
  const registrars = JSON.parse(env.PLATFORM_REGISTRARS ?? "{}") as Record<string, string>;
  return entraAuth({ tenantId, clientId, audience: env.PLATFORM_AUDIENCE, registrars });
}

const auth = authFromEnv();
const store = new Store(env.PLATFORM_DB ?? "dashboard.db", env.PLATFORM_DB_JOURNAL === "delete" ? "delete" : "wal");

let key: string | null = null;
try {
  key = dashboardKey(env);
} catch (error) {
  console.error(`dashboard: no iroh key: ${(error as Error).message}`);
}
const prober = key
  ? await irohProber({ key, timeoutMs: Number(env.PLATFORM_PROBE_TIMEOUT_MS ?? 5000) })
  : offProber("no PLATFORM_DASHBOARD_KEY or PLATFORM_DASHBOARD_KEY_FILE");
console.log(prober.off ? `dashboard: live status off: ${prober.off}` : `dashboard: iroh endpoint ${prober.endpointId}`);

const version = env.PLATFORM_VERSION ?? pkg.version;
const server = Bun.serve({ port: Number(env.PORT ?? 8080), fetch: createApp({ store, auth, prober, version }) });
console.log(`dashboard ${version} on http://localhost:${server.port}`);

// Container Apps stops a replica with SIGTERM when it scales to zero.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, async () => {
    await server.stop();
    await prober.close();
    store.close();
    process.exit(0);
  });
}

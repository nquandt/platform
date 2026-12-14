/**
 * The dashboard's HTTP API and pages.
 *
 * - `GET /healthz`, `GET /v1/version` (with the dashboard's iroh `endpointId`): no sign-in.
 * - `POST /v1/deployments`: a product's release workflow registers a deploy (see auth.ts). No sign-in by Container
 *   Apps; the app checks the bearer token.
 * - `GET /v1/overview`, `GET /v1/products/{product}/deployments`: JSON for people.
 * - `GET /`, `GET /products/{product}`: the pages.
 */

import type { Registration } from "../status/platform-status.ts";
import { type Auth, AuthError } from "./auth.ts";
import { compatibility, type Edge } from "./compat.ts";
import { overviewPage, productPage } from "./page.ts";
import type { Probe, Prober } from "./probe.ts";
import type { Deployment, Store } from "./store.ts";

export const API_VERSION = 1;

export interface AppOptions {
  store: Store;
  auth: Auth;
  prober: Prober;
  version: string;
  /** One line for each registration (and each refused one) and each new probe result. Default: console.log. */
  log?: (line: string) => void;
}

export interface ProductView {
  deployment: Deployment;
  probe: Probe;
}

export interface Overview {
  products: ProductView[];
  compatibility: Edge[];
  recent: Deployment[];
  liveStatus: { on: boolean; detail: string; endpointId: string | null };
}

export function createApp(options: AppOptions): (request: Request) => Promise<Response> {
  const { store, auth, prober } = options;
  const log = options.log ?? ((line: string) => console.log(line));
  // A probe result is logged once: a cached result (same time) is not logged again.
  const logged = new Map<string, string>();
  const probe = async (endpointId: string | undefined, product: string): Promise<Probe> => {
    const result = await prober.probe(endpointId, product);
    if (logged.get(product) !== result.at) {
      logged.set(product, result.at);
      log(
        result.state === "awake"
          ? `dashboard: status ${product}: awake, ${result.reply.version}, ${result.ms} ms, checks ${result.reply.checks.map((c) => `${c.name}=${c.state}`).join(" ") || "none"}`
          : `dashboard: status ${product}: ${result.state}: ${result.detail}`,
      );
    }
    return result;
  };

  const overview = async (): Promise<Overview> => {
    const latest = store.latest();
    const probes = await Promise.all(latest.map((d) => probe(d.endpointId, d.product)));
    const products = latest.map((deployment, i) => ({ deployment, probe: probes[i]! }));
    return {
      products,
      compatibility: compatibility(
        products.map(({ deployment, probe }) => {
          // A product that answers says what it runs; otherwise use what its deploy registered.
          const live = probe.state === "awake" ? probe.reply : null;
          return {
            product: deployment.product,
            version: live?.version ?? deployment.version,
            api: live?.api ?? deployment.api,
            requires: live?.requires ?? deployment.requires,
          };
        }),
      ),
      recent: store.recent(),
      liveStatus: {
        on: !prober.off,
        detail: prober.off ?? "the dashboard dials each product over iroh while you look",
        endpointId: prober.endpointId,
      },
    };
  };

  return async (request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method;
    try {
      if (path === "/healthz") return new Response("ok\n");
      if (path === "/v1/version")
        return json({
          version: options.version,
          api: API_VERSION,
          endpointId: prober.endpointId,
          alpn: "platform/status/1",
        });

      if (path === "/v1/deployments") {
        if (method !== "POST") return error(405, "method_not_allowed", "use POST");
        const registrar = await auth.registrar(request);
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return error(400, "bad_request", "the body is not JSON");
        }
        const registration = validate(body);
        if (registration.product !== registrar.product) {
          const why = `this deploy app registers "${registrar.product}", not "${registration.product}"`;
          log(`dashboard: registration refused: 403: ${why}`);
          return error(403, "forbidden", why);
        }
        const added = store.add(registration, registrar.id);
        log(`dashboard: registered ${added.product} ${added.version} (deploy app ${registrar.id})`);
        return json(added, 201);
      }

      if (method !== "GET") return error(405, "method_not_allowed", "use GET");
      auth.viewer(request);

      if (path === "/v1/overview") return json(await overview());
      let match = /^\/v1\/products\/([a-z][a-z0-9-]{0,62})\/deployments$/.exec(path);
      if (match) return json(store.history(match[1]!, limit(url)));
      if (path === "/") return html(overviewPage(await overview(), options.version));
      match = /^\/products\/([a-z][a-z0-9-]{0,62})$/.exec(path);
      if (match) {
        const history = store.history(match[1]!, limit(url));
        if (!history.length) return error(404, "not_found", `no deployments of ${match[1]}`);
        return html(productPage(history, await probe(history[0]!.endpointId, match[1]!), options.version));
      }
      return error(404, "not_found", "no such path");
    } catch (e) {
      if (path === "/v1/deployments" && (e instanceof AuthError || e instanceof BadRequest))
        log(`dashboard: registration refused: ${e instanceof AuthError ? e.status : 400}: ${e.message}`);
      if (e instanceof AuthError) return error(e.status, e.status === 401 ? "unauthorized" : "forbidden", e.message);
      if (e instanceof BadRequest) return error(400, "bad_request", e.message);
      console.error(`dashboard: ${method} ${path}:`, e);
      return error(500, "internal", "internal error");
    }
  };
}

class BadRequest extends Error {}

const NAME = /^[a-z][a-z0-9-]{0,62}$/;
const HEX64 = /^[0-9a-f]{64}$/;

/** Checks a registration and keeps only the known fields. */
export function validate(value: unknown): Registration {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequest("the body is not an object");
  const body = value as Record<string, unknown>;
  const text = (name: string, max: number, required = false): string | undefined => {
    const v = body[name];
    if (v === undefined || v === null || v === "") {
      if (required) throw new BadRequest(`${name} is needed`);
      return undefined;
    }
    if (typeof v !== "string" || v.length > max)
      throw new BadRequest(`${name} must be a string of at most ${max} characters`);
    return v;
  };
  const product = text("product", 63, true)!;
  if (!NAME.test(product)) throw new BadRequest("product: lower case letters, digits and hyphens");
  const version = text("version", 64, true)!;
  const url = text("url", 500);
  if (url) httpUrl(url, "url");
  const runUrl = text("runUrl", 500);
  if (runUrl) httpUrl(runUrl, "runUrl");
  const commit = text("commit", 40);
  if (commit && !/^[0-9a-f]{7,40}$/i.test(commit)) throw new BadRequest("commit: a Git commit ID");
  const endpointId = text("endpointId", 64)?.toLowerCase();
  if (endpointId && !HEX64.test(endpointId)) throw new BadRequest("endpointId: 64 hexadecimal characters");
  const api = body.api;
  if (api !== undefined && (!Number.isInteger(api) || (api as number) < 0)) throw new BadRequest("api: an integer");

  let requires: Registration["requires"];
  if (body.requires !== undefined) {
    if (!body.requires || typeof body.requires !== "object" || Array.isArray(body.requires))
      throw new BadRequest("requires: an object");
    requires = {};
    for (const [name, need] of Object.entries(body.requires as Record<string, unknown>).slice(0, 20)) {
      const n = need as Record<string, unknown> | null;
      if (!NAME.test(name) || !n || typeof n.version !== "string" || n.version.length > 100)
        throw new BadRequest(`requires.${name}: { version: string, api?: number }`);
      requires[name] = { version: n.version, ...(Number.isInteger(n.api) ? { api: n.api as number } : {}) };
    }
  }

  let links: Record<string, string> | undefined;
  if (body.links !== undefined) {
    if (!body.links || typeof body.links !== "object" || Array.isArray(body.links))
      throw new BadRequest("links: an object");
    const entries = Object.entries(body.links as Record<string, unknown>);
    if (entries.length > 20) throw new BadRequest("links: at most 20");
    links = {};
    for (const [name, href] of entries) {
      if (!name || name.length > 40 || typeof href !== "string" || href.length > 500)
        throw new BadRequest(`links.${name}: a name and a URL`);
      links[name] = httpUrl(href, `links.${name}`);
    }
  }

  return {
    product,
    version,
    ...(url ? { url } : {}),
    ...(commit ? { commit: commit.toLowerCase() } : {}),
    ...(runUrl ? { runUrl } : {}),
    ...(endpointId ? { endpointId } : {}),
    ...(api !== undefined ? { api: api as number } : {}),
    ...(requires ? { requires } : {}),
    ...(links ? { links } : {}),
  };
}

/** Only http and https: a link is put in the page, so no `javascript:`. */
function httpUrl(value: string, name: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new BadRequest(`${name}: not a URL`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new BadRequest(`${name}: only http and https`);
  return parsed.toString();
}

function limit(url: URL): number {
  const n = Number(url.searchParams.get("limit") ?? 50);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 500) : 50;
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value, null, 2), { status, headers: { "content-type": "application/json" } });
}

function html(body: string): Response {
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'",
      "x-content-type-options": "nosniff",
    },
  });
}

function error(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, status);
}

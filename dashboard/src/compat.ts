/**
 * The compatibility matrix (platform docs/releases.md), checked against what is deployed: each product's
 * `requires` (from `GET /v1/version`, live or as registered) against the newest registered deployment of each
 * product it needs.
 */
import type { StatusReply } from "../status/platform-status.ts";

export interface Edge {
  consumer: string;
  needs: string;
  /** For example ">=0.19.1". */
  range: string;
  api?: number;
  /** What is deployed, or null when the product is not registered. */
  deployed: { version: string; api?: number } | null;
  state: "ok" | "broken" | "unknown";
  detail: string;
}

export interface CompatInput {
  product: string;
  version: string;
  api?: number;
  requires?: StatusReply["requires"];
}

export function compatibility(products: CompatInput[]): Edge[] {
  const byName = new Map(products.map((p) => [p.product, p]));
  const edges: Edge[] = [];
  for (const consumer of products) {
    for (const [needs, need] of Object.entries(consumer.requires ?? {})) {
      const range = String(need?.version ?? "*");
      const api = typeof need?.api === "number" ? need.api : undefined;
      const dep = byName.get(needs);
      const base = { consumer: consumer.product, needs, range, ...(api === undefined ? {} : { api }) };
      if (!dep) {
        edges.push({ ...base, deployed: null, state: "unknown", detail: `${needs} is not registered` });
        continue;
      }
      const deployed = { version: dep.version, ...(dep.api === undefined ? {} : { api: dep.api }) };
      const problems: string[] = [];
      if (!satisfies(dep.version, range)) problems.push(`${needs} ${dep.version} is not ${range}`);
      if (api !== undefined && dep.api !== undefined && dep.api !== api) problems.push(`API ${dep.api}, needs ${api}`);
      if (problems.length) edges.push({ ...base, deployed, state: "broken", detail: problems.join("; ") });
      else if (api !== undefined && dep.api === undefined)
        edges.push({ ...base, deployed, state: "unknown", detail: `${needs} did not report its API version` });
      else edges.push({ ...base, deployed, state: "ok", detail: `${needs} ${dep.version} is ${range}` });
    }
  }
  return edges.sort((a, b) => a.consumer.localeCompare(b.consumer) || a.needs.localeCompare(b.needs));
}

/** A version that is not semver (for example "dev") satisfies nothing but "*". */
function satisfies(version: string, range: string): boolean {
  if (range === "*" || range === "") return true;
  try {
    return Bun.semver.satisfies(version.replace(/^v/, ""), range);
  } catch {
    return false;
  }
}

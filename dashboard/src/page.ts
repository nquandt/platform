/**
 * The pages: server-rendered HTML, no script. Every value from a registration or a status reply is escaped.
 */

import type { Check } from "../status/platform-status.ts";
import type { Overview, ProductView } from "./app.ts";
import type { Edge } from "./compat.ts";
import type { Probe } from "./probe.ts";
import type { Deployment } from "./store.ts";

export function overviewPage(view: Overview, version: string): string {
  const broken = view.compatibility.filter((e) => e.state === "broken").length;
  const awake = view.products.filter((p) => p.probe.state === "awake").length;
  const body = `
  <header>
    <h1>Platform</h1>
    <p class="sub">${view.products.length} products · ${awake} awake · ${
      broken ? `<span class="bad">${broken} incompatible</span>` : "compatible"
    } · <a href="/">Refresh</a></p>
  </header>
  ${view.liveStatus.on ? "" : `<p class="notice">Live status is off: ${esc(view.liveStatus.detail)}. Versions and links come from the deploys.</p>`}
  <section class="grid">
    ${view.products.length ? view.products.map(card).join("") : `<p class="empty">No product has registered yet. See dashboard/README.md, "Register a product".</p>`}
  </section>
  <h2>Compatibility</h2>
  ${compatTable(view.compatibility)}
  <h2>Recent deploys</h2>
  ${deployTable(view.recent, true)}
  <footer>Dashboard ${esc(version)}${view.liveStatus.endpointId ? ` · endpoint <code title="${esc(view.liveStatus.endpointId)}">${esc(view.liveStatus.endpointId.slice(0, 10))}…</code>` : ""}</footer>`;
  return layout("Platform", body);
}

export function productPage(history: Deployment[], probe: Probe, version: string): string {
  const latest = history[0]!;
  const body = `
  <header>
    <p class="crumb"><a href="/">Platform</a> /</p>
    <h1>${esc(latest.product)} ${pill(probe)}</h1>
    <p class="sub">${esc(probeLine(probe, latest))}</p>
  </header>
  <section class="grid">${card({ deployment: latest, probe })}</section>
  <h2>Deploys</h2>
  ${deployTable(history, false)}
  <footer>Dashboard ${esc(version)}</footer>`;
  return layout(`${latest.product} · Platform`, body);
}

function card({ deployment: d, probe }: ProductView): string {
  const live = probe.state === "awake" ? probe.reply : null;
  const drift =
    live && live.version !== d.version
      ? `<span class="warn" title="the deploy registered ${esc(d.version)}">runs ${esc(live.version)}</span>`
      : "";
  const links = [
    ...(d.url ? [["Open", d.url] as const] : []),
    ...(d.runUrl ? [["Deploy run", d.runUrl] as const] : []),
    ...Object.entries(d.links ?? {}),
  ];
  return `
    <article class="card">
      <div class="row"><h3><a href="/products/${esc(d.product)}">${esc(d.product)}</a></h3>${pill(probe)}</div>
      <p class="version"><strong>${esc(d.version)}</strong>${d.api !== undefined ? ` <span class="muted">API ${esc(d.api)}</span>` : ""} ${drift}</p>
      <p class="muted">Deployed ${ago(d.registeredAt)}${d.commit ? ` · <code>${esc(d.commit.slice(0, 7))}</code>` : ""}</p>
      <p class="muted small">${esc(probeLine(probe, d))}</p>
      ${live?.checks.length ? `<ul class="checks">${live.checks.map(check).join("")}</ul>` : ""}
      ${links.length ? `<p class="links">${links.map(([n, href]) => `<a href="${esc(href)}" rel="noreferrer">${esc(n)}</a>`).join("")}</p>` : ""}
    </article>`;
}

function check(c: Check): string {
  // The probe checks the reply, but a status reply comes from another service: the class is escaped and only a known state.
  const state = c.state === "ok" || c.state === "warn" || c.state === "fail" ? c.state : "unknown";
  return `<li><span class="dot ${esc(state)}"></span>${esc(c.name)}${c.detail ? ` <span class="muted">— ${esc(c.detail)}</span>` : ""}</li>`;
}

function pill(probe: Probe): string {
  if (probe.state === "awake") {
    const failing = probe.reply.checks.filter((c) => c.state === "fail").length;
    const warning = probe.reply.checks.filter((c) => c.state === "warn").length;
    if (failing) return `<span class="pill fail">${failing} failing</span>`;
    if (warning) return `<span class="pill warn">degraded</span>`;
    return `<span class="pill ok">awake</span>`;
  }
  if (probe.state === "asleep") return `<span class="pill sleep" title="${esc(probe.detail)}">asleep</span>`;
  return `<span class="pill unknown" title="${esc(probe.detail)}">no status</span>`;
}

function probeLine(probe: Probe, d: Deployment): string {
  if (probe.state === "awake") return `Up since ${ago(probe.reply.startedAt)} · answered in ${probe.ms} ms`;
  if (probe.state === "asleep") return `Asleep: ${probe.detail}`;
  return d.endpointId ? `No status: ${probe.detail}` : "No status endpoint registered";
}

function compatTable(edges: Edge[]): string {
  if (!edges.length) return `<p class="empty">No product states what it needs yet ("requires" in GET /v1/version).</p>`;
  return `<table>
    <thead><tr><th>Product</th><th>Needs</th><th>Range</th><th>Deployed</th><th></th></tr></thead>
    <tbody>${edges
      .map(
        (e) => `<tr>
        <td>${esc(e.consumer)}</td><td>${esc(e.needs)}</td>
        <td><code>${esc(e.range)}</code>${e.api !== undefined ? ` · API ${esc(e.api)}` : ""}</td>
        <td>${e.deployed ? `${esc(e.deployed.version)}${e.deployed.api !== undefined ? ` · API ${esc(e.deployed.api)}` : ""}` : "—"}</td>
        <td><span class="dot ${e.state === "broken" ? "fail" : e.state === "ok" ? "ok" : "warn"}"></span>${esc(e.detail)}</td>
      </tr>`,
      )
      .join("")}</tbody></table>`;
}

function deployTable(deploys: Deployment[], showProduct: boolean): string {
  if (!deploys.length) return `<p class="empty">No deploys yet.</p>`;
  return `<table>
    <thead><tr>${showProduct ? "<th>Product</th>" : ""}<th>Version</th><th>When</th><th>Commit</th><th>By</th><th></th></tr></thead>
    <tbody>${deploys
      .map(
        (d) => `<tr>
        ${showProduct ? `<td><a href="/products/${esc(d.product)}">${esc(d.product)}</a></td>` : ""}
        <td>${esc(d.version)}</td>
        <td title="${esc(d.registeredAt)}">${ago(d.registeredAt)}</td>
        <td>${d.commit ? `<code>${esc(d.commit.slice(0, 7))}</code>` : "—"}</td>
        <td class="muted">${esc(d.registeredBy.startsWith("dev:") ? d.registeredBy : "deploy app")}</td>
        <td>${d.runUrl ? `<a href="${esc(d.runUrl)}" rel="noreferrer">run</a>` : ""}</td>
      </tr>`,
      )
      .join("")}</tbody></table>`;
}

export function ago(iso: string, now = Date.now()): string {
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return "at an unknown time";
  if (s < 60) return "just now";
  const units: [number, string][] = [
    [86_400, "d"],
    [3600, "h"],
    [60, "min"],
  ];
  for (const [size, unit] of units) if (s >= size) return `${Math.floor(s / size)} ${unit} ago`;
  return "just now";
}

export function esc(value: unknown): string {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: light dark; --bg:#f7f7f5; --fg:#1d1d1b; --muted:#6b6b66; --card:#fff; --line:#e4e3de;
    --ok:#1f8a4c; --warn:#b7791f; --fail:#c53030; --sleep:#6b7280; --accent:#2f5bd3; }
  @media (prefers-color-scheme: dark) { :root { --bg:#141413; --fg:#ecebe6; --muted:#9a998f; --card:#1e1e1c;
    --line:#2e2e2b; --ok:#4cc38a; --warn:#e0a84a; --fail:#f07171; --sleep:#9ca3af; --accent:#7ea2ff; } }
  * { box-sizing: border-box; }
  body { margin: 0 auto; max-width: 1120px; padding: 32px 24px 48px; background: var(--bg); color: var(--fg);
    font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  a { color: var(--accent); text-decoration: none; } a:hover { text-decoration: underline; }
  h1 { font-size: 24px; margin: 0; display: flex; gap: 12px; align-items: center; }
  h2 { font-size: 16px; margin: 32px 0 12px; }
  h3 { font-size: 16px; margin: 0; }
  header { margin-bottom: 20px; } .sub, .muted { color: var(--muted); } .sub { margin: 4px 0 0; }
  .crumb { margin: 0 0 4px; color: var(--muted); }
  .small { font-size: 12px; } code { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
  .notice { background: var(--card); border: 1px solid var(--line); border-left: 3px solid var(--warn);
    padding: 10px 14px; border-radius: 6px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 16px; }
  .card p { margin: 6px 0 0; } .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .version strong { font-size: 18px; font-variant-numeric: tabular-nums; }
  .pill { font-size: 12px; font-weight: 500; padding: 1px 8px; border-radius: 999px; border: 1px solid currentColor; white-space: nowrap; }
  .pill.ok { color: var(--ok); } .pill.warn { color: var(--warn); } .pill.fail { color: var(--fail); }
  .pill.sleep, .pill.unknown { color: var(--sleep); } .bad { color: var(--fail); } .warn { color: var(--warn); }
  .checks { list-style: none; padding: 0; margin: 10px 0 0; border-top: 1px solid var(--line); padding-top: 8px; }
  .checks li { margin: 2px 0; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; background: var(--sleep); }
  .dot.ok { background: var(--ok); } .dot.warn { background: var(--warn); } .dot.fail { background: var(--fail); }
  .links { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 10px !important; }
  table { width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-weight: 500; color: var(--muted); font-size: 12px; } tr:last-child td { border-bottom: 0; }
  td { font-variant-numeric: tabular-nums; }
  .empty { color: var(--muted); } footer { margin-top: 32px; color: var(--muted); font-size: 12px; }
</style>
</head>
<body>${body}
</body>
</html>`;
}

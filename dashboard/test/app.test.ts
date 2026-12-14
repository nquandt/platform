import { beforeAll, describe, expect, test } from "bun:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWK, SignJWT } from "jose";
import { createApp } from "../src/app.ts";
import { devAuth, entraAuth } from "../src/auth.ts";
import { compatibility } from "../src/compat.ts";
import { offProber, type Probe, type Prober } from "../src/probe.ts";
import { Store } from "../src/store.ts";
import { registerMain } from "../status/platform-status.ts";

const ID = "a".repeat(64);

function fakeProber(probes: Record<string, Probe>): Prober {
  return {
    endpointId: "d".repeat(64),
    off: null,
    probe: async (_id, product) =>
      probes[product] ?? { state: "asleep", detail: "no answer in 5 s", at: new Date().toISOString() },
    close: async () => {},
  };
}

function devApp(prober: Prober = offProber("test")) {
  const store = new Store();
  return { store, app: createApp({ store, auth: devAuth(), prober, version: "0.1.0" }) };
}

const register = (app: (r: Request) => Promise<Response>, product: string, body: object) =>
  app(
    new Request("http://x/v1/deployments", {
      method: "POST",
      headers: { "x-platform-dev-product": product, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

describe("registration", () => {
  test("a deploy is stored and is the product's latest", async () => {
    const { app, store } = devApp();
    expect((await register(app, "sand", { product: "sand", version: "0.19.2" })).status).toBe(201);
    const res = await register(app, "sand", {
      product: "sand",
      version: "0.19.3",
      commit: "3A55298",
      endpointId: ID.toUpperCase(),
      links: { Logs: "https://portal.azure.com/#logs" },
      ignored: "x",
    });
    expect(res.status).toBe(201);
    const latest = store.latest();
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({ version: "0.19.3", commit: "3a55298", endpointId: ID, registeredBy: "dev:sand" });
    expect(latest[0]).not.toHaveProperty("ignored");
    expect(store.history("sand").map((d) => d.version)).toEqual(["0.19.3", "0.19.2"]);
  });

  test("a deploy app registers only its own product", async () => {
    const { app } = devApp();
    const res = await register(app, "orchestra", { product: "sand", version: "1.0.0" });
    expect(res.status).toBe(403);
  });

  test("bad bodies are refused", async () => {
    const { app } = devApp();
    for (const body of [
      { product: "Sand", version: "1" },
      { product: "sand" },
      { product: "sand", version: "1", links: { x: "javascript:alert(1)" } },
      { product: "sand", version: "1", url: "ftp://x" },
      { product: "sand", version: "1", endpointId: "xyz" },
      { product: "sand", version: "1", requires: { switchboard: ">=1" } },
    ])
      expect((await register(app, "sand", body)).status).toBe(400);
  });
});

describe("the pages", () => {
  test("the overview shows status, checks, drift and compatibility, escaped", async () => {
    const at = new Date().toISOString();
    const { app } = devApp(
      fakeProber({
        sand: {
          state: "awake",
          ms: 42,
          at,
          reply: {
            protocol: 1,
            product: "sand",
            version: "0.19.4",
            api: 1,
            startedAt: at,
            requires: { switchboard: { version: ">=0.11.0", api: 1 } },
            checks: [{ name: "<script>x</script>", state: "fail", detail: "db" }],
          },
        },
      }),
    );
    await register(app, "sand", {
      product: "sand",
      version: "0.19.3",
      endpointId: ID,
      links: { "<b>": "https://example.com/?a=1&b=2" },
    });
    await register(app, "switchboard", { product: "switchboard", version: "0.10.1", api: 1 });
    const html = await (await app(new Request("http://x/"))).text();
    expect(html).toContain("runs 0.19.4"); // live version differs from the registered one
    expect(html).toContain("1 failing");
    expect(html).toContain("asleep"); // switchboard
    expect(html).toContain("switchboard 0.10.1 is not &gt;=0.11.0");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;b&gt;");
    expect(html).toContain("https://example.com/?a=1&amp;b=2");
  });

  test("the API versions are escaped, also from a live status reply", async () => {
    const at = new Date().toISOString();
    const { app } = devApp(
      fakeProber({
        sand: {
          state: "awake",
          ms: 5,
          at,
          // A product's reply is not trusted: its api need not be a number.
          reply: {
            protocol: 1,
            product: "sand",
            version: "0.19.5",
            api: "<img src=x>" as never,
            startedAt: at,
            checks: [],
          },
        },
      }),
    );
    await register(app, "sand", { product: "sand", version: "0.19.5", endpointId: ID, api: 1 });
    await register(app, "agentplane", {
      product: "agentplane",
      version: "0.6.0",
      requires: { sand: { version: ">=0.19.1", api: 1 } },
    });
    const html = await (await app(new Request("http://x/"))).text();
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("API &lt;img src=x&gt;"); // the deployed API in the compatibility table
  });

  test("the log: each registration, each refused one, and each new probe result once", async () => {
    const lines: string[] = [];
    const at = new Date().toISOString();
    const store = new Store();
    const prober = fakeProber({
      sand: {
        state: "awake",
        ms: 7,
        at,
        reply: {
          protocol: 1,
          product: "sand",
          version: "0.19.6",
          startedAt: at,
          checks: [{ name: "store", state: "ok" }],
        },
      },
    });
    const app = createApp({ store, auth: devAuth(), prober, version: "0.1.0", log: (line) => lines.push(line) });
    expect((await register(app, "sand", { product: "sand", version: "0.19.6", endpointId: ID })).status).toBe(201);
    expect((await register(app, "sand", { product: "orchestra", version: "5.2.0" })).status).toBe(403);
    expect((await register(app, "sand", { product: "sand" })).status).toBe(400);
    await app(new Request("http://x/"));
    await app(new Request("http://x/")); // the same (cached) result: not logged again
    expect(lines).toEqual([
      "dashboard: registered sand 0.19.6 (deploy app dev:sand)",
      'dashboard: registration refused: 403: this deploy app registers "sand", not "orchestra"',
      "dashboard: registration refused: 400: version is needed",
      "dashboard: status sand: awake, 0.19.6, 7 ms, checks store=ok",
    ]);
  });

  test("viewers must be signed in (Container Apps sets the principal)", async () => {
    const store = new Store();
    const app = createApp({
      store,
      auth: entraAuth({ tenantId: "t", clientId: "c", registrars: {}, keys: async () => new Uint8Array() as never }),
      prober: offProber("test"),
      version: "0.1.0",
    });
    expect((await app(new Request("http://x/"))).status).toBe(401);
    expect((await app(new Request("http://x/", { headers: { "x-ms-client-principal-name": "a@b" } }))).status).toBe(
      200,
    );
    expect((await app(new Request("http://x/healthz"))).status).toBe(200);
    expect((await (await app(new Request("http://x/v1/version"))).json()).api).toBe(1);
  });
});

test("compatibility: ok, broken by version or API, unknown", () => {
  const edges = compatibility([
    { product: "agentplane", version: "0.4.1", requires: { sand: { version: ">=0.19.1", api: 1 } } },
    {
      product: "orchestra",
      version: "5.0.0",
      requires: { sand: { version: ">=0.20.0" }, nothing: { version: ">=1.0.0" } },
    },
    { product: "sand", version: "0.19.3", api: 2 },
  ]);
  expect(edges.map((e) => [e.consumer, e.needs, e.state])).toEqual([
    ["agentplane", "sand", "broken"],
    ["orchestra", "nothing", "unknown"],
    ["orchestra", "sand", "broken"],
  ]);
  expect(edges[0]!.detail).toBe("API 2, needs 1");
});

describe("Entra registration and the register command", () => {
  const tenantId = "11111111-1111-1111-1111-111111111111";
  const clientId = "22222222-2222-2222-2222-222222222222";
  const deployApp = "33333333-3333-3333-3333-333333333333";
  let jwk: JWK;
  let sign: (claims: Record<string, unknown>) => Promise<string>;

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    jwk = { ...(await exportJWK(publicKey)), kid: "k", alg: "RS256" };
    sign = (claims) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: "RS256", kid: "k" })
        .setIssuer(`https://login.microsoftonline.com/${tenantId}/v2.0`)
        .setAudience(`api://${clientId}`)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
  });

  function serve() {
    const store = new Store();
    const auth = entraAuth({
      tenantId,
      clientId,
      registrars: { [deployApp]: "agentplane" },
      keys: createLocalJWKSet({ keys: [jwk] }),
    });
    const server = Bun.serve({
      port: 0,
      fetch: createApp({ store, auth, prober: offProber("test"), version: "0.1.0" }),
    });
    return { store, server, url: `http://localhost:${server.port}` };
  }

  test("roles and the app ID are checked", async () => {
    const { server, url } = serve();
    const post = async (token: string) =>
      (
        await fetch(`${url}/v1/deployments`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}` },
          body: JSON.stringify({ product: "agentplane", version: "1.0.0" }),
        })
      ).status;
    expect(await post(await sign({ azp: deployApp, roles: ["Platform.Register"] }))).toBe(201);
    expect(await post(await sign({ azp: deployApp, roles: [] }))).toBe(403);
    expect(await post(await sign({ azp: "44444444-4444-4444-4444-444444444444", roles: ["Platform.Register"] }))).toBe(
      403,
    );
    expect(await post("not-a-token")).toBe(401);
    server.stop(true);
  });

  test("`register` sends the deploy with what the product's /v1/version says", async () => {
    const { server, url, store } = serve();
    const product = Bun.serve({
      port: 0,
      fetch: () => Response.json({ version: "0.4.1", api: 1, requires: { sand: { version: ">=0.19.1", api: 1 } } }),
    });
    const key = "5".repeat(64);
    const code = await registerMain(
      [
        "--dashboard",
        url,
        "--product",
        "agentplane",
        "--version",
        "0.4.1",
        "--url",
        `http://localhost:${product.port}`,
        "--link",
        "Repo=https://github.com/nquandt/agentplane",
        "--status-key-hex",
        key,
      ],
      {
        PLATFORM_TOKEN: await sign({ azp: deployApp, roles: ["Platform.Register"] }),
        GITHUB_SHA: "e591d38",
        GITHUB_SERVER_URL: "https://github.com",
        GITHUB_REPOSITORY: "nquandt/agentplane",
        GITHUB_RUN_ID: "42",
      },
    );
    expect(code).toBe(0);
    expect(store.latest()[0]).toMatchObject({
      product: "agentplane",
      api: 1,
      requires: { sand: { version: ">=0.19.1", api: 1 } },
      commit: "e591d38",
      runUrl: "https://github.com/nquandt/agentplane/actions/runs/42",
      links: { Repo: "https://github.com/nquandt/agentplane" },
    });
    expect(store.latest()[0]!.endpointId).toHaveLength(64);
    server.stop(true);
    product.stop(true);
  });

  test("`register` does not fail a deploy when there is no dashboard (unless --strict)", async () => {
    const args = ["--dashboard", "http://127.0.0.1:9", "--product", "sand", "--version", "1.0.0", "--token", "x"];
    expect(await registerMain(args, {})).toBe(0);
    expect(await registerMain([...args, "--strict"], {})).toBe(1);
    expect(await registerMain(["--product", "sand", "--version", "1.0.0"], {})).toBe(0); // no URL at all
  });
});

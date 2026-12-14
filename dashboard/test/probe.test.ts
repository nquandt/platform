import { describe, expect, test } from "bun:test";
import { productPage } from "../src/page.ts";
import { parseStatusReply } from "../src/probe.ts";
import type { Deployment } from "../src/store.ts";

const good = {
  protocol: 1,
  product: "sand",
  version: "0.23.2",
  api: 1,
  requires: { switchboard: { version: ">=0.12.0", api: 1 } },
  startedAt: "2026-12-09T10:00:00.000Z",
  checks: [{ name: "store", state: "ok", detail: "sqlite", at: "2026-12-09T10:00:01.000Z" }],
};

describe("dashboard/src/probe.ts parseStatusReply", () => {
  test("a valid reply passes, and unknown fields are dropped", () => {
    expect(parseStatusReply({ ...good, extra: "<b>x</b>" }, "sand")).toEqual(good as never);
    const minimal = { protocol: 1, product: "sand", version: "1", startedAt: good.startedAt, checks: [] };
    expect(parseStatusReply(minimal, "sand")).toEqual(minimal as never);
  });

  test("the product must be the one that was dialed", () => {
    expect(() => parseStatusReply(good, "switchboard")).toThrow('answers as "sand"');
  });

  test("a check state outside the enum is refused", () => {
    const reply = { ...good, checks: [{ name: "x", state: 'ok"><a href="https://evil.example">' }] };
    expect(() => parseStatusReply(reply, "sand")).toThrow("checks[0].state");
  });

  test("wrong types and shapes are refused", () => {
    const cases: [object, string][] = [
      [{ ...good, protocol: 2 }, "protocol"],
      [{ ...good, version: 1 }, "version"],
      [{ ...good, version: "v".repeat(65) }, "version"],
      [{ ...good, api: "1" }, "api"],
      [{ ...good, api: -1 }, "api"],
      [{ ...good, startedAt: "yesterday" }, "startedAt"],
      [{ ...good, checks: "ok" }, "checks"],
      [{ ...good, checks: Array.from({ length: 65 }, () => ({ name: "c", state: "ok" })) }, "checks"],
      [{ ...good, checks: [null] }, "checks[0]"],
      [{ ...good, checks: [{ name: 1, state: "ok" }] }, "checks[0].name"],
      [{ ...good, checks: [{ name: "c", state: "ok", detail: {} }] }, "checks[0].detail"],
      [{ ...good, checks: [{ name: "c", state: "ok", at: "later" }] }, "checks[0].at"],
      [{ ...good, requires: [] }, "requires"],
      [{ ...good, requires: { sand: { version: 3 } } }, "requires.sand.version"],
    ];
    for (const [reply, what] of cases) expect(() => parseStatusReply(reply, "sand")).toThrow(what);
    expect(() => parseStatusReply(null, "sand")).toThrow("protocol");
    expect(() => parseStatusReply([good], "sand")).toThrow("protocol");
  });
});

describe("dashboard/src/page.ts checks", () => {
  test("a check state that is not in the enum never reaches the markup", () => {
    const deployment: Deployment = {
      id: 1,
      product: "sand",
      version: "0.23.2",
      registeredAt: "2026-12-09T10:00:00.000Z",
      registeredBy: "dev:test",
    } as Deployment;
    const evil = 'ok"><a href="https://evil.example">x</a><span class="';
    const html = productPage(
      [deployment],
      {
        state: "awake",
        ms: 3,
        at: good.startedAt,
        reply: { ...good, checks: [{ name: "<i>n</i>", state: evil as never }] } as never,
      },
      "0.1.0",
    );
    expect(html).not.toContain("evil.example");
    expect(html).not.toContain("<i>n</i>");
    expect(html).toContain('<span class="dot unknown"></span>&lt;i&gt;n&lt;/i&gt;');
  });
});

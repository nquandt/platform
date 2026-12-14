import { describe, expect, test } from "bun:test";
import {
  DEFAULTS,
  IMAGE_REPOSITORY,
  imageTag,
  localBuildCommand,
  mergeProfile,
  missingImageMessage,
  parseArgs,
  registrarsByApp,
  registrarsSource,
  resourceNames,
  templateParameters,
} from "../scripts/deploy.ts";

const CLIENT = "11111111-1111-1111-1111-111111111111";
const TENANT = "22222222-2222-2222-2222-222222222222";

describe("dashboard/scripts/deploy.ts", () => {
  test("parseArgs takes the flags and refuses an unknown one", () => {
    expect(parseArgs(["--tag", "dashboard-v0.2.0", "--dry-run"])).toEqual({
      tag: "dashboard-v0.2.0",
      baseOnly: false,
      dryRun: true,
    });
    expect(() => parseArgs(["--fast"])).toThrow("unknown option --fast");
  });

  test("--build takes only local", () => {
    expect(parseArgs(["--build", "local"])).toEqual({ build: "local", baseOnly: false, dryRun: false });
    expect(() => parseArgs(["--build", "acr"])).toThrow("--build must be local");
    expect(() => parseArgs(["--build"])).toThrow("--build needs a value");
  });

  test("no image is built in Azure and no Azure Container Registry is used: a local buildx push or a clear stop", async () => {
    const source = await Bun.file(new URL("../scripts/deploy.ts", import.meta.url)).text();
    expect(source).not.toContain('"acr"');
    expect(source).not.toContain("azurecr.io");
    const image = `${IMAGE_REPOSITORY}:v0.2.0`;
    expect(image).toBe("ghcr.io/nquandt/platform-dashboard:v0.2.0");
    expect(localBuildCommand(image)).toEqual([
      "docker",
      "buildx",
      "build",
      "--platform",
      "linux/amd64",
      "--provenance=false",
      "--sbom=false",
      "--tag",
      image,
      "--push",
      ".",
    ]);
    const message = missingImageMessage(image);
    expect(message).toContain(`the image ${image} is not in the GitHub Container Registry`);
    expect(message).toContain("dashboard.yml");
    expect(message).toContain("docker login ghcr.io");
    expect(message).toContain("--build local");
  });

  test("mergeProfile needs a client ID and a tenant ID and refuses an unknown field", () => {
    expect(mergeProfile({ clientId: CLIENT, tenantId: TENANT })).toEqual({
      ...DEFAULTS,
      clientId: CLIENT,
      tenantId: TENANT,
    });
    if (!DEFAULTS.clientId) expect(() => mergeProfile(undefined)).toThrow("PLATFORM_CLIENT_ID");
    if (!DEFAULTS.tenantId) expect(() => mergeProfile({ clientId: CLIENT })).toThrow("AZURE_TENANT_ID");
    expect(() => mergeProfile({ clientId: CLIENT, tenantId: TENANT, secret: "x" })).toThrow('unknown field "secret"');
  });

  test("the repository holds no tenant ID and no registrar app ID", async () => {
    const source = await Bun.file(new URL("../scripts/deploy.ts", import.meta.url)).text();
    expect(source).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    const example = await Bun.file(new URL("../registrars.example.json", import.meta.url)).json();
    expect(Object.entries(example).filter(([key, value]) => key !== "_" && value !== "")).toEqual([]);
  });

  test("registrarsSource: the variable wins over the file, and neither is an error", () => {
    expect(registrarsSource('{"sand":"a"}', '{"sand":"b"}')).toEqual({ sand: "a" });
    expect(registrarsSource("", '{"sand":"b"}')).toEqual({ sand: "b" });
    expect(registrarsSource(undefined, '{"sand":"b"}')).toEqual({ sand: "b" });
    expect(() => registrarsSource(undefined, undefined)).toThrow("DASHBOARD_REGISTRARS");
    expect(() => registrarsSource("[]", undefined)).toThrow("JSON object");
    expect(() => registrarsSource('{"sand":1}', undefined)).toThrow('"sand"');
  });

  test("resourceNames keeps the storage name of the old deploy-poc.sh", () => {
    // printf '%s/%s' 00000000-0000-0000-0000-000000000000 rg-platform | sha256sum | cut -c1-8
    expect(resourceNames("00000000-0000-0000-0000-000000000000", "rg-platform")).toEqual({
      storage: "platformst82973b0c",
    });
  });

  test("registrarsByApp turns product -> app ID around and drops the empty ones", () => {
    expect(JSON.parse(registrarsByApp({ _: "note", sand: "a", switchboard: "b", orchestra: "" }))).toEqual({
      a: "sand",
      b: "switchboard",
    });
  });

  test("imageTag drops the dashboard- prefix of the release tag", () => {
    expect(imageTag("dashboard-v0.1.1")).toBe("v0.1.1");
    expect(imageTag("0.1.1-abc1234")).toBe("0.1.1-abc1234");
  });

  test("templateParameters: base mode deploys no app and no registry parameter", () => {
    const parameters = templateParameters({
      profile: { ...DEFAULTS, clientId: CLIENT, tenantId: TENANT },
      names: { storage: "platformstx" },
      baseOnly: true,
      tag: "v1",
      registrars: "{}",
    });
    expect(parameters.deployBase).toEqual({ value: true });
    expect(parameters.deployApp).toEqual({ value: false });
    expect(parameters.clientId).toEqual({ value: CLIENT });
    expect(parameters.registrars).toEqual({ value: "{}" });
    expect(parameters.registryName).toBeUndefined();
    expect(parameters.acrPullAssignmentName).toBeUndefined();
  });
});

#!/usr/bin/env bun
/**
 * Deploy the platform dashboard to the POC, in its own resource group (ADR 0008, ADR 0009), in the deploy shape of
 * ADR 0010: dashboard/infra/main.bicep declares the Azure resources; this script drives it.
 *
 *   bun scripts/deploy.ts                              deploy the app; its image must be in the registry
 *   bun scripts/deploy.ts --tag dashboard-v0.2.0       the release tag (the image tag is the part after "dashboard-")
 *   bun scripts/deploy.ts --build local                build a missing image with the local docker buildx and push it (no CI)
 *   bun scripts/deploy.ts --base-only                  make or update the base resources only (the owner; the first time)
 *   bun scripts/deploy.ts --dry-run                    print the plan and run `az deployment group what-if`; change nothing
 *   bun scripts/deploy.ts --config <file>              a profile (JSON, outside the repository) over the defaults below
 *
 * Needs PLATFORM_CLIENT_ID (or "clientId" in the profile): the Entra app "Platform dashboard (POC)" (dashboard/README.md,
 * "First setup"); AZURE_TENANT_ID (or "tenantId" in the profile): its tenant; and the registrars (registrarsSource
 * below): DASHBOARD_REGISTRARS or a local registrars.json. Needs: az (signed in), bun, git. The app deploy needs Contributor
 * of the resource group.
 *
 * The deploy builds no image. The workflow dashboard.yml builds and pushes `ghcr.io/nquandt/platform-dashboard:<tag>`
 * with GitHub Actions (job "image"); without CI, `--build local` builds it here (Docker with buildx, after
 * `docker login ghcr.io`). A missing image stops the deploy before any change, with these two ways to get it.
 *
 * Everything is in rg-platform: the environment "platform-env", the log workspace "platform-logs" and the storage
 * account "platformst<suffix>" with the file share "dashboard", mounted at /data: the SQLite file and the iroh key. The app scales to zero. Container Apps
 * authentication (Entra) signs people in; /healthz, /v1/version and /v1/deployments are excluded from it.
 */
import { createHash } from "node:crypto";
import { join } from "node:path";

/** The POC. A profile (--config) can replace any of these; it has identifiers only, never a credential. */
export const DEFAULTS = {
  resourceGroup: "rg-platform",
  location: "centralus",
  tenantId: process.env.AZURE_TENANT_ID ?? "",
  clientId: process.env.PLATFORM_CLIENT_ID ?? "",
};
export type Profile = typeof DEFAULTS;

export interface Options {
  tag?: string;
  /** "local": build a missing image with the local docker buildx and push it. */
  build?: "local";
  baseOnly: boolean;
  dryRun: boolean;
  config?: string;
}

export function parseArgs(argv: string[]): Options {
  const options: Options = { baseOnly: false, dryRun: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]!;
    const value = () => {
      const next = argv[++index];
      if (next === undefined || next.startsWith("--")) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === "--tag") options.tag = value();
    else if (arg === "--config") options.config = value();
    else if (arg === "--build") {
      if (value() !== "local")
        throw new Error("--build must be local (a build with the local docker buildx); CI builds the image otherwise");
      options.build = "local";
    } else if (arg === "--base-only") options.baseOnly = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else throw new Error(`unknown option ${arg}`);
  }
  return options;
}

/** The defaults, then the profile. An unknown field or a value that is not a string is refused. */
export function mergeProfile(profile: unknown): Profile {
  if (profile === undefined) profile = {};
  if (typeof profile !== "object" || profile === null || Array.isArray(profile))
    throw new Error("the profile must be a JSON object");
  const merged: Profile = { ...DEFAULTS };
  for (const [key, value] of Object.entries(profile)) {
    if (!(key in DEFAULTS)) throw new Error(`the profile has an unknown field "${key}"`);
    if (typeof value !== "string" || value === "")
      throw new Error(`the profile field "${key}" must be a string that is not empty`);
    merged[key as keyof Profile] = value;
  }
  if (!merged.clientId)
    throw new Error(
      "set PLATFORM_CLIENT_ID (or clientId in the profile): the Entra app of the dashboard (dashboard/README.md)",
    );
  if (!merged.tenantId)
    throw new Error("set AZURE_TENANT_ID (or tenantId in the profile): the tenant of the dashboard's Entra app");
  return merged;
}

/**
 * The registrars, product -> deploy app ID (the shape of registrars.example.json). The variable DASHBOARD_REGISTRARS
 * (the release workflow) wins; else registrars.json next to package.json (local, Git ignores it). Neither is an
 * error: a deploy with no registrars would drop every registration.
 */
export function registrarsSource(env: string | undefined, file: string | undefined): Record<string, string> {
  const text = env?.trim() ? env : file;
  if (text === undefined)
    throw new Error("set DASHBOARD_REGISTRARS or write registrars.json (see registrars.example.json)");
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    throw new Error("the registrars must be a JSON object");
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== "string") throw new Error(`the registrar "${key}" must be a string`);
  }
  return parsed as Record<string, string>;
}

/** The storage account name with a suffix: the first 8 hex of sha256("<subscription>/<group>") (as the old deploy-poc.sh). */
export function resourceNames(subscription: string, resourceGroup: string) {
  const suffix = createHash("sha256").update(`${subscription}/${resourceGroup}`).digest("hex").slice(0, 8);
  return { storage: `platformst${suffix}` };
}

/** The image repository in the GitHub Container Registry. The same as imageRepository in infra/main.bicep. */
export const IMAGE_REPOSITORY = "ghcr.io/nquandt/platform-dashboard";

/**
 * True when GHCR has the tag. The image is public, so an anonymous token reads it; a private image answers no token
 * and counts as missing (the deploy then stops with the message below).
 */
export async function imageInRegistry(tag: string): Promise<boolean> {
  const repository = IMAGE_REPOSITORY.slice("ghcr.io/".length);
  const token = await fetch(`https://ghcr.io/token?scope=repository:${repository}:pull`).then(
    (response) => (response.ok ? (response.json() as Promise<{ token?: string }>) : null),
    () => null,
  );
  if (!token?.token) return false;
  return fetch(`https://ghcr.io/v2/${repository}/manifests/${tag}`, {
    method: "HEAD",
    headers: {
      Authorization: `Bearer ${token.token}`,
      Accept:
        "application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.index.v1+json",
    },
  }).then(
    (response) => response.status === 200,
    () => false,
  );
}

/** registrars.json is product -> app ID; the app wants app ID -> product, without the empty ones and "_". */
export function registrarsByApp(registrars: Record<string, string>): string {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(registrars)
        .filter(([key, value]) => key !== "_" && value)
        .map(([key, value]) => [value, key]),
    ),
  );
}

/**
 * The command of a local build and push (`--build local`): `docker buildx` for linux/amd64, one image manifest (no
 * provenance or SBOM attestation, so the image is one manifest with one tag).
 */
export function localBuildCommand(image: string): string[] {
  return [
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
  ];
}

/** The text of a missing image: how to get it. */
export function missingImageMessage(image: string): string {
  return (
    `the image ${image} is not in the GitHub Container Registry (or it is private). The deploy does not build images. Get it one of two ways:\n` +
    `  - GitHub Actions: the workflow dashboard.yml (a tag push dashboard-v<version>, or a manual run for the tag) builds and pushes it (job "image");\n` +
    `  - this computer, with Docker and buildx: run docker login ghcr.io, then the deploy again with --build local.`
  );
}

/** The image tag: the release tag without "dashboard-" (dashboard-v0.1.1 -> v0.1.1). */
export const imageTag = (tag: string) => tag.replace(/^dashboard-/, "");

/** The parameters of infra/main.bicep, as an ARM parameters file. */
export function templateParameters(input: {
  profile: Profile;
  names: { storage: string };
  baseOnly: boolean;
  tag: string;
  registrars: string;
}): Record<string, { value: string | boolean }> {
  const { profile, names } = input;
  const parameters: Record<string, string | boolean> = {
    location: profile.location,
    storageName: names.storage,
    deployBase: input.baseOnly,
    deployApp: !input.baseOnly,
    imageTag: input.tag,
    tenantId: profile.tenantId,
    clientId: profile.clientId,
    registrars: input.registrars,
  };
  return Object.fromEntries(Object.entries(parameters).map(([name, value]) => [name, { value }]));
}

async function run(command: string[], options: { allowFailure?: boolean } = {}): Promise<string> {
  const full = process.platform === "win32" && command[0] === "az" ? ["cmd", "/c", ...command] : command;
  const child = Bun.spawn(full, {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, MSYS_NO_PATHCONV: "1" },
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0 && !options.allowFailure) throw new Error(`${command.slice(0, 4).join(" ")} failed:\n${err.trim()}`);
  return code === 0 ? out.trim() : "";
}
const az = (args: string[], options?: { allowFailure?: boolean }) => run(["az", ...args], options);

async function main(argv: string[]): Promise<number> {
  const options = parseArgs(argv);
  const profile = mergeProfile(options.config ? await Bun.file(options.config).json() : undefined);
  const root = join(import.meta.dir, "..");
  process.chdir(root);
  const rg = ["--resource-group", profile.resourceGroup];

  if (!options.dryRun && (await run(["git", "status", "--porcelain", "--untracked-files=no", "--", "."])) !== "") {
    throw new Error("dashboard/ has uncommitted changes; commit them first");
  }
  const subscription = await az(["account", "show", "--query", "id", "-o", "tsv"]);
  const names = resourceNames(subscription, profile.resourceGroup);
  const version = ((await Bun.file("package.json").json()) as { version: string }).version;
  const tag = imageTag(options.tag ?? `${version}-${await run(["git", "rev-parse", "--short", "HEAD"])}`);
  const registrarsFile = Bun.file("registrars.json");
  const registrars = registrarsByApp(
    registrarsSource(
      process.env.DASHBOARD_REGISTRARS,
      (await registrarsFile.exists()) ? await registrarsFile.text() : undefined,
    ),
  );

  console.log(
    `deploy: ${options.baseOnly ? "base resources" : `app ${tag}`} in ${profile.resourceGroup} (storage ${names.storage})`,
  );

  if (options.baseOnly) {
    if (!options.dryRun)
      await az([
        "group",
        "create",
        "-n",
        profile.resourceGroup,
        "-l",
        profile.location,
        "--tags",
        "product=platform",
        "-o",
        "none",
      ]);
  } else if (!options.dryRun) {
    const image = `${IMAGE_REPOSITORY}:${tag}`;
    if (await imageInRegistry(tag)) {
      console.log(`deploy: the image ${image} is in the registry`);
    } else if (options.build === "local") {
      console.log(`deploy: --build local: build ${image} with docker buildx and push it (docker login ghcr.io first)`);
      const child = Bun.spawn(localBuildCommand(image), { stdin: "ignore", stdout: "inherit", stderr: "inherit" });
      if ((await child.exited) !== 0) throw new Error(`the local build of ${image} failed (docker buildx)`);
    } else {
      throw new Error(missingImageMessage(image));
    }
  }

  // A relative path: az on Windows does not read a POSIX path.
  const parametersFile = `.deploy-parameters-${crypto.randomUUID()}.json`;
  const parameters = templateParameters({ profile, names, baseOnly: options.baseOnly, tag, registrars });
  await Bun.write(
    parametersFile,
    JSON.stringify({
      $schema: "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
      contentVersion: "1.0.0.0",
      parameters,
    }),
  );
  try {
    const deployment = [
      ...rg,
      "--name",
      options.baseOnly ? "dashboard-base" : "dashboard-app",
      "--template-file",
      "infra/main.bicep",
      "--parameters",
      `@${parametersFile}`,
    ];
    if (options.dryRun) {
      console.log(
        await az([
          "deployment",
          "group",
          "what-if",
          ...deployment,
          "--no-pretty-print",
          "--query",
          "changes[].{change:changeType, resource:resourceId}",
          "-o",
          "table",
        ]),
      );
      return 0;
    }
    const fqdn = await az([
      "deployment",
      "group",
      "create",
      ...deployment,
      "--query",
      "properties.outputs.fqdn.value",
      "-o",
      "tsv",
    ]);
    if (options.baseOnly) {
      console.log("deploy: base resources are ready");
      return 0;
    }
    console.log(`deploy: https://${fqdn} (${tag})`);
    for (let attempt = 0; attempt < 30; attempt++) {
      const info = await fetch(`https://${fqdn}/v1/version`).then(
        (response) => (response.ok ? response.text() : null),
        () => null,
      );
      if (info) {
        console.log(`deploy: healthy: ${info}`);
        return 0;
      }
      await Bun.sleep(5000);
    }
    console.error("deploy: /v1/version did not answer");
    return 1;
  } finally {
    await Bun.file(parametersFile).delete();
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(`deploy: ${(error as Error).message}`);
      process.exit(1);
    },
  );
}

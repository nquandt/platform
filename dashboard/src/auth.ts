/**
 * Who calls the dashboard.
 *
 * - Registrars (`POST /v1/deployments`): a product's deploy app, app-only, with an Entra token for the dashboard's
 *   app and the app role `Platform.Register`. The app ID in the token (`azp`, or `appid` in a v1 token) must be in
 *   PLATFORM_REGISTRARS, which names the one product that the app may register. So the deploy app of one product
 *   cannot register another product.
 * - Viewers (the page and the GET paths): people. Container Apps authentication (Entra) signs them in before the
 *   request gets here and sets `x-ms-client-principal-*`; it removes those headers from what the client sends.
 *   Which people may sign in is the Entra app's "assignment required" setting.
 * - Dev (PLATFORM_DEV_AUTH=1): no Entra. A viewer is "dev"; a registrar sends `x-platform-dev-product: <product>`.
 *   Only for a local computer.
 */
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

export const REGISTER_ROLE = "Platform.Register";

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403 = 401,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export interface Registrar {
  /** The product this caller may register. */
  product: string;
  /** For the record: the app ID, or "dev:<product>". */
  id: string;
}

export interface Viewer {
  name: string;
}

export interface Auth {
  registrar(request: Request): Promise<Registrar>;
  viewer(request: Request): Viewer;
}

export interface EntraOptions {
  tenantId: string;
  /** The dashboard's app: its client ID and its app ID URI are both accepted as the audience. */
  clientId: string;
  audience?: string;
  /** App ID of a deploy app → the product it registers. */
  registrars: Record<string, string>;
  /** Tests give their own keys. */
  keys?: JWTVerifyGetKey;
}

export function entraAuth(options: EntraOptions): Auth {
  const keys =
    options.keys ??
    createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${options.tenantId}/discovery/v2.0/keys`));
  const audiences = [options.clientId, options.audience ?? `api://${options.clientId}`];
  const issuers = [
    `https://login.microsoftonline.com/${options.tenantId}/v2.0`,
    `https://sts.windows.net/${options.tenantId}/`,
  ];
  const registrars = Object.fromEntries(
    Object.entries(options.registrars).map(([app, product]) => [app.toLowerCase(), product]),
  );

  return {
    async registrar(request) {
      const match = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "");
      if (!match) throw new AuthError("a bearer token is needed");
      let payload: Record<string, unknown>;
      try {
        ({ payload } = await jwtVerify(match[1]!, keys, { audience: audiences, issuer: issuers }));
      } catch (error) {
        throw new AuthError(`the token is not valid: ${(error as Error).message}`);
      }
      const roles = Array.isArray(payload.roles) ? payload.roles : [];
      if (!roles.includes(REGISTER_ROLE)) throw new AuthError(`the token has no role ${REGISTER_ROLE}`, 403);
      const app = String(payload.azp ?? payload.appid ?? "").toLowerCase();
      const product = registrars[app];
      if (!product) throw new AuthError(`the app ${app || "(none)"} is not in PLATFORM_REGISTRARS`, 403);
      return { product, id: app };
    },
    viewer(request) {
      const name = request.headers.get("x-ms-client-principal-name");
      if (!name) throw new AuthError("sign in first");
      return { name };
    },
  };
}

export function devAuth(): Auth {
  return {
    async registrar(request) {
      const product = request.headers.get("x-platform-dev-product");
      if (!product) throw new AuthError("dev auth: the header x-platform-dev-product is missing");
      return { product, id: `dev:${product}` };
    },
    viewer: () => ({ name: "dev" }),
  };
}

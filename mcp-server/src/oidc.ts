import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { URL } from "node:url";
import { spawn } from "node:child_process";

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scopes: string;
  audience?: string;
  callbackTimeoutMs: number;
}

interface OidcDiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
}

interface TokenResponse {
  access_token: string;
  expires_in?: number;
}

const createCodeVerifier = (): string => {
  return randomBytes(64).toString("base64url");
};

const createCodeChallenge = (codeVerifier: string): string => {
  return createHash("sha256").update(codeVerifier).digest("base64url");
};

const createState = (): string => {
  return randomBytes(32).toString("hex");
};

const openBrowser = (url: string): void => {
  const platform = process.platform;
  const command =
    platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";

  const args = platform === "win32" ? ["/c", "start", "", url] : [url];

  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
  });

  child.unref();
};

const isOidcConfigured = (): boolean => {
  return Boolean(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID);
};

const getConfigFromEnv = (): OidcConfig | undefined => {
  if (!isOidcConfigured()) {
    return undefined;
  }

  const callbackTimeoutMs = Number(
    process.env.OIDC_CALLBACK_TIMEOUT_MS ?? 180000
  );

  return {
    issuer: String(process.env.OIDC_ISSUER_URL),
    clientId: String(process.env.OIDC_CLIENT_ID),
    clientSecret: process.env.OIDC_CLIENT_SECRET,
    redirectUri:
      process.env.OIDC_REDIRECT_URI ?? "http://127.0.0.1:8787/callback",
    scopes: process.env.OIDC_SCOPES ?? "openid profile email",
    audience: process.env.OIDC_AUDIENCE,
    callbackTimeoutMs,
  };
};

const readJsonBody = async (response: Response): Promise<unknown> => {
  const bodyText = await response.text();

  if (!bodyText) {
    return {};
  }

  return JSON.parse(bodyText) as unknown;
};

const discoverEndpoints = async (
  issuer: string
): Promise<OidcDiscoveryDocument> => {
  const discoveryUrl = new URL(".well-known/openid-configuration", issuer);
  const response = await fetch(discoveryUrl, { method: "GET" });

  if (!response.ok) {
    throw new Error(
      `Unable to fetch OIDC discovery document: ${response.status} ${response.statusText}`
    );
  }

  const payload = (await readJsonBody(
    response
  )) as Partial<OidcDiscoveryDocument>;

  if (!payload.authorization_endpoint || !payload.token_endpoint) {
    throw new Error("OIDC discovery document is missing required endpoints");
  }

  return {
    authorization_endpoint: payload.authorization_endpoint,
    token_endpoint: payload.token_endpoint,
  };
};

const waitForAuthorizationCode = async (
  redirectUri: string,
  expectedState: string,
  timeoutMs: number
): Promise<string> => {
  const redirect = new URL(redirectUri);
  const listenHost = redirect.hostname;
  const listenPort = Number(redirect.port || 80);
  const expectedPath = redirect.pathname;

  return await new Promise<string>((resolve, reject) => {
    let settled = false;

    const finish = (handler: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      server.close(() => handler());
    };

    const sendHtml = (
      res: ServerResponse<IncomingMessage>,
      statusCode: number,
      title: string,
      message: string
    ): void => {
      res.statusCode = statusCode;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(
        `<!doctype html><html><body><h1>${title}</h1><p>${message}</p></body></html>`
      );
    };

    const server = createServer((req, res) => {
      const reqUrl = new URL(req.url ?? "/", redirect.origin);

      if (reqUrl.pathname !== expectedPath) {
        sendHtml(res, 404, "Not found", "The callback path is invalid.");
        return;
      }

      const state = reqUrl.searchParams.get("state");
      const code = reqUrl.searchParams.get("code");
      const error = reqUrl.searchParams.get("error");

      if (error) {
        sendHtml(
          res,
          400,
          "Authentication failed",
          `The identity provider returned: ${error}`
        );
        finish(() => reject(new Error(`OIDC callback failed: ${error}`)));
        return;
      }

      if (!state || state !== expectedState || !code) {
        sendHtml(
          res,
          400,
          "Authentication failed",
          "Missing or invalid callback parameters."
        );
        finish(() => reject(new Error("Invalid OIDC callback state or code")));
        return;
      }

      sendHtml(
        res,
        200,
        "Authentication complete",
        "You can close this tab and return to your terminal."
      );
      finish(() => resolve(code));
    });

    server.on("error", (error) => {
      finish(() => reject(error));
    });

    server.listen(listenPort, listenHost);

    const timer = setTimeout(() => {
      finish(() => reject(new Error("Timed out waiting for OIDC callback")));
    }, timeoutMs);
  });
};

const exchangeCodeForToken = async (
  tokenEndpoint: string,
  config: OidcConfig,
  code: string,
  codeVerifier: string
): Promise<TokenResponse> => {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: codeVerifier,
  });

  if (config.clientSecret) {
    body.set("client_secret", config.clientSecret);
  }

  const response = await fetch(tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const payload = (await readJsonBody(response)) as Partial<TokenResponse> & {
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !payload.access_token) {
    const description =
      payload.error_description ?? payload.error ?? "Unknown error";
    throw new Error(`Token exchange failed: ${description}`);
  }

  return {
    access_token: payload.access_token,
    expires_in: payload.expires_in,
  };
};

export interface OidcTokenProvider {
  isEnabled: () => boolean;
  getAccessToken: () => Promise<string | undefined>;
  ensureAuthenticated: () => Promise<void>;
}

export const createOidcTokenProvider = (): OidcTokenProvider => {
  const config = getConfigFromEnv();
  if (!config) {
    return {
      isEnabled: () => false,
      getAccessToken: async () => undefined,
      ensureAuthenticated: async () => undefined,
    };
  }

  let cachedToken: string | undefined;
  let expiresAt = 0;
  let inFlightAuthentication: Promise<void> | undefined;

  const authenticate = async (): Promise<void> => {
    const discovery = await discoverEndpoints(config.issuer);
    const state = createState();
    const codeVerifier = createCodeVerifier();
    const codeChallenge = createCodeChallenge(codeVerifier);

    const authUrl = new URL(discovery.authorization_endpoint);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", config.clientId);
    authUrl.searchParams.set("redirect_uri", config.redirectUri);
    authUrl.searchParams.set("scope", config.scopes);
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");

    if (config.audience) {
      authUrl.searchParams.set("audience", config.audience);
    }

    console.log("Opening browser for OIDC login...");
    openBrowser(authUrl.toString());

    const code = await waitForAuthorizationCode(
      config.redirectUri,
      state,
      config.callbackTimeoutMs
    );

    const token = await exchangeCodeForToken(
      discovery.token_endpoint,
      config,
      code,
      codeVerifier
    );

    cachedToken = token.access_token;
    expiresAt = token.expires_in
      ? Date.now() + Math.max(token.expires_in - 30, 5) * 1000
      : Date.now() + 300000;
  };

  const ensureAuthenticated = async (): Promise<void> => {
    const tokenValid = Boolean(cachedToken) && Date.now() < expiresAt;
    if (tokenValid) {
      return;
    }

    if (!inFlightAuthentication) {
      inFlightAuthentication = authenticate().finally(() => {
        inFlightAuthentication = undefined;
      });
    }

    await inFlightAuthentication;
  };

  return {
    isEnabled: () => true,
    ensureAuthenticated,
    getAccessToken: async () => {
      await ensureAuthenticated();
      return cachedToken;
    },
  };
};

import { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, JWTPayload } from "jose";

export interface OidcValidationConfig {
  issuer: string;
  audience: string;
  jwksUri: string;
}

export type JwtVerifier = (token: string) => Promise<JWTPayload>;

const getOidcValidationConfigFromEnv = (): OidcValidationConfig | undefined => {
  const issuer = process.env.OIDC_ISSUER_URL;
  const audience = process.env.OIDC_AUDIENCE;
  const jwksUri = process.env.OIDC_JWKS_URI;

  if (!issuer || !audience || !jwksUri) {
    return undefined;
  }

  return {
    issuer,
    audience,
    jwksUri,
  };
};

export const createJwtVerifier = (
  config: OidcValidationConfig
): JwtVerifier => {
  const jwks = createRemoteJWKSet(new URL(config.jwksUri));

  return async (token: string): Promise<JWTPayload> => {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.audience,
    });

    return payload;
  };
};

const getBearerToken = (
  authorizationHeader: string | undefined
): string | undefined => {
  if (!authorizationHeader) {
    return undefined;
  }

  const [scheme, token] = authorizationHeader.split(" ");
  if (!scheme || !token || scheme.toLowerCase() !== "bearer") {
    return undefined;
  }

  return token;
};

export const createAuthMiddleware = (verifier: JwtVerifier) => {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = getBearerToken(req.header("authorization"));

    if (!token) {
      res.status(401).json({ message: "Missing bearer token" });
      return;
    }

    try {
      const payload = await verifier(token);
      res.locals.auth = payload;
      next();
    } catch {
      res.status(401).json({ message: "Invalid or expired bearer token" });
    }
  };
};

export const createOptionalAuthMiddlewareFromEnv = () => {
  const config = getOidcValidationConfigFromEnv();

  if (!config) {
    return {
      enabled: false,
      middleware: (_req: Request, _res: Response, next: NextFunction): void => {
        next();
      },
    };
  }

  return {
    enabled: true,
    middleware: createAuthMiddleware(createJwtVerifier(config)),
  };
};

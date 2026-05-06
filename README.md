# MCP Server OIDC Monorepo

This repository contains three TypeScript workspaces:

- `api`: Express API with in-memory user CRUD and JWT validation
- `mcp-server`: MCP server exposing user tools backed by the API and OIDC login
- `mcp-client`: MCP client that connects to the MCP server over HTTP

## Structure

- `api/`
- `mcp-server/`
- `mcp-client/`

## Prerequisites

- Node.js 20+
- npm 10+

## Install

```bash
npm install
```

## Configure Environment

Create `.env` files from the workspace examples:

```bash
cp api/.env.example api/.env
cp mcp-server/.env.example mcp-server/.env
cp mcp-client/.env.example mcp-client/.env
```

## Configure Identity Provider

Create OIDC applications in your provider (Auth0, Okta, Entra ID, Keycloak, etc.) with these requirements:

1. **MCP server app (client used for browser login)**
2. `redirect_uri` set to `http://127.0.0.1:8787/callback` (or your chosen value)
3. Authorization Code flow with PKCE enabled
4. Scopes including at least `openid profile email`
5. Access token audience/resource configured for the API

Then set values in:

- `mcp-server/.env`
	- `OIDC_ISSUER_URL`
	- `OIDC_CLIENT_ID`
	- `OIDC_CLIENT_SECRET` (optional for public PKCE clients)
	- `OIDC_REDIRECT_URI`
	- `OIDC_SCOPES`
	- `OIDC_AUDIENCE`
- `api/.env`
	- `OIDC_ISSUER_URL`
	- `OIDC_AUDIENCE`
	- `OIDC_JWKS_URI`

The `OIDC_AUDIENCE` in `mcp-server/.env` and `api/.env` should match.

### Auth0 Setup (Recommended Example)

Use this section if Auth0 is your Identity Provider.

1. Create an API in Auth0:
	- Go to **Auth0 Dashboard -> Applications -> APIs -> Create API**.
	- Name: `users-api` (or any name).
	- Identifier: `https://users-api.local` (this value is your audience).
	- Signing Algorithm: `RS256`.

2. Create an application for the MCP server login flow:
	- Go to **Applications -> Applications -> Create Application**.
	- Name: `users-mcp-server`.
	- Application Type: **Regular Web Application**.

3. Configure the application URLs:
	- Allowed Callback URLs: `http://127.0.0.1:8787/callback`
	- Allowed Logout URLs: `http://127.0.0.1:8787/callback`
	- Allowed Web Origins: `http://127.0.0.1:8787`

4. Configure the environment variables.

For `mcp-server/.env`:

```dotenv
API_BASE_URL=http://localhost:3001
MCP_PORT=3000
MCP_PATH=/mcp
OIDC_ISSUER_URL=https://YOUR_AUTH0_DOMAIN/
OIDC_CLIENT_ID=YOUR_AUTH0_APP_CLIENT_ID
OIDC_CLIENT_SECRET=YOUR_AUTH0_APP_CLIENT_SECRET
OIDC_REDIRECT_URI=http://127.0.0.1:8787/callback
OIDC_SCOPES=openid profile email
OIDC_AUDIENCE=https://users-api.local
OIDC_CALLBACK_TIMEOUT_MS=180000
```

For `api/.env`:

```dotenv
PORT=3001
OIDC_ISSUER_URL=https://YOUR_AUTH0_DOMAIN/
OIDC_AUDIENCE=https://users-api.local
OIDC_JWKS_URI=https://YOUR_AUTH0_DOMAIN/.well-known/jwks.json
```

5. Notes:
	- Keep the trailing slash in `OIDC_ISSUER_URL` (for example `https://tenant.us.auth0.com/`).
	- Use the exact same audience string in both `mcp-server/.env` and `api/.env`.
	- If you choose a public client in Auth0, leave `OIDC_CLIENT_SECRET` empty.

## Build

```bash
npm run build
```

## Run

### All-in-one (recommended)

Start both the API and MCP server together using [mprocs](https://github.com/pvolok/mprocs):

```bash
npm run dev:all
```

This launches both processes side-by-side in a split terminal UI. Press `q` to quit all processes.

When OIDC values are configured, the MCP server opens your browser for login at startup (or on first protected request). After login, the server forwards a bearer JWT to the API, and the API validates it using JWKS.

### Manually (separate terminals)

1. Start the API:

```bash
npm run start -w api
```

2. Start the MCP server (HTTP endpoint):

```bash
npm run start -w mcp-server
```

By default, the MCP server is available at `http://localhost:3000/mcp` and calls the API at `http://localhost:3001`.

Optional environment variables:

- `API_BASE_URL` (default: `http://localhost:3001`)
- `MCP_PORT` (default: `3000`)
- `MCP_PATH` (default: `/mcp`)
- `OIDC_ISSUER_URL`
- `OIDC_CLIENT_ID`
- `OIDC_CLIENT_SECRET`
- `OIDC_REDIRECT_URI` (default: `http://127.0.0.1:8787/callback`)
- `OIDC_SCOPES` (default: `openid profile email`)
- `OIDC_AUDIENCE`
- `OIDC_CALLBACK_TIMEOUT_MS` (default: `180000`)

3. In another terminal, run the MCP client:

```bash
npm run start -w mcp-client
```

Optional client environment variable:

- `MCP_SERVER_URL` (default: `http://localhost:3000/mcp`)

### API JWT Validation

The API validates bearer tokens on all `/users` endpoints when these are set:

- `OIDC_ISSUER_URL`
- `OIDC_AUDIENCE`
- `OIDC_JWKS_URI`

If these are not set, the API runs without JWT enforcement and logs a warning.

## Add to Claude

Once the API and MCP server are running, register the server with Claude using the `claude mcp add` command.

### HTTP transport (recommended)

```bash
claude mcp add --transport http users-mcp-server http://localhost:3000/mcp
```

This registers the server under the name `users-mcp-server` using the streamable HTTP transport. Replace the URL if you changed `MCP_PORT` or `MCP_PATH`.

### Verify registration

```bash
claude mcp list
```

You should see `users-mcp-server` in the list. Claude will now have access to the `list-users`, `create-user`, `update-user`, and `delete-user` tools provided by this server.

> **Note:** The MCP server must be running (and OIDC login completed, if configured) before Claude attempts to use its tools. Start the server with `npm run dev:all` or manually as described in the [Run](#run) section above.

## Architecture: Identity Flow

This section describes how MCP clients invoke the server and how identity is propagated through the system.

### How It Works

1. **MCP Client Request**: Claude (or another MCP client) sends a tool call request to the MCP server over HTTP
2. **OIDC Authentication**: When the MCP server starts with OIDC configured:
   - It performs an Authorization Code flow with PKCE
   - The server opens a browser for user login
   - After successful login, it receives an access token
3. **Token Forwarding**: For each API call, the MCP server:
   - Retrieves the access token from the OIDC token provider
   - Adds it to the request as a Bearer token in the `Authorization` header
   - Forwards the tool call to the API
4. **API Validation**: The API validates the JWT using the configured JWKS endpoint
   - If valid, the request is processed
   - If invalid or missing, the request is rejected with 401 Unauthorized

### Sequence Diagram

```mermaid
sequenceDiagram
    participant Client as MCP Client<br/>(Claude)
    participant MCP as MCP Server
    participant OIDC as Identity Provider<br/>(Auth0, Okta, etc.)
    participant API as API Server
    
    Client->>MCP: POST /mcp<br/>list-users tool call
    
    alt OIDC Configured & First Request
        MCP->>OIDC: 1. Initiate OAuth Code Flow
        OIDC-->>MCP: Authorization URL
        MCP->>MCP: 2. Open browser for user login
        Note over OIDC: User logs in & consents
        OIDC->>MCP: 3. Callback with auth code
        MCP->>OIDC: 4. Exchange code for access token<br/>(POST /token)
        OIDC-->>MCP: access_token + expires_in
        MCP->>MCP: 5. Cache access token
    end
    
    MCP->>API: GET /users<br/>Authorization: Bearer {access_token}
    
    API->>API: Validate JWT using JWKS
    
    alt JWT Valid
        API-->>MCP: 200 OK + users data
        MCP-->>Client: Tool result with users
    else JWT Invalid
        API-->>MCP: 401 Unauthorized
        MCP-->>Client: Error: Unauthorized
    end
```

### Without OIDC

If OIDC is not configured, the MCP server forwards requests to the API without a Bearer token:

```mermaid
sequenceDiagram
    participant Client as MCP Client
    participant MCP as MCP Server
    participant API as API Server
    
    Client->>MCP: Tool call
    MCP->>API: Forward request (no auth header)
    API->>API: Process request (no JWT validation)
    API-->>MCP: Response data
    MCP-->>Client: Tool result
```

> **Note:** When OIDC is configured, token refresh is handled automatically. The MCP server caches the access token and requests a new one when it expires.

## Test

Run all implemented tests (API CRUD + MCP handler logic):

```bash
npm test
```

# MCP Server OIDC Monorepo

This repository contains three TypeScript workspaces:

- `api`: Express API with in-memory user CRUD
- `mcp-server`: MCP server exposing user tools backed by the API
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

3. In another terminal, run the MCP client:

```bash
npm run start -w mcp-client
```

Optional client environment variable:

- `MCP_SERVER_URL` (default: `http://localhost:3000/mcp`)

## Test

Run all implemented tests (API CRUD + MCP handler logic):

```bash
npm test
```

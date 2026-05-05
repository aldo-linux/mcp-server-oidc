import "dotenv/config";
import express, { Request, Response } from "express";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createApiRequest, handleToolCall, tools } from "./serverLogic.js";
import { createOidcTokenProvider } from "./oidc.js";

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:3001";
const MCP_PORT = Number(process.env.MCP_PORT ?? 3000);
const MCP_PATH = process.env.MCP_PATH ?? "/mcp";

const app = express();
app.use(express.json());

const oidcTokenProvider = createOidcTokenProvider();

if (!oidcTokenProvider.isEnabled()) {
  console.warn(
    "OIDC is not configured in mcp-server. Requests will be forwarded without a bearer token."
  );
}

const createServer = (): Server => {
  const server = new Server(
    {
      name: "users-mcp-server",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const apiRequest = createApiRequest(
    API_BASE_URL,
    oidcTokenProvider.getAccessToken
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const args = (request.params.arguments ?? {}) as Record<string, unknown>;
      return await handleToolCall(request.params.name, args, apiRequest);
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${
              error instanceof Error ? error.message : String(error)
            }`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
};

const handleMcpRequest = async (req: Request, res: Response): Promise<void> => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on("close", () => {
      transport.close();
      server.close();
    });
  } catch (error) {
    console.error("Error handling MCP request:", error);

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error",
        },
        id: null,
      });
    }
  }
};

app.post(MCP_PATH, async (req: Request, res: Response) => {
  await handleMcpRequest(req, res);
});

app.get(MCP_PATH, async (req: Request, res: Response) => {
  await handleMcpRequest(req, res);
});

app.delete(MCP_PATH, (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not allowed.",
    },
    id: null,
  });
});

app.listen(MCP_PORT, () => {
  console.log(
    `MCP HTTP server listening on http://localhost:${MCP_PORT}${MCP_PATH}`
  );

  if (oidcTokenProvider.isEnabled()) {
    oidcTokenProvider.ensureAuthenticated().catch((error) => {
      console.error("Initial OIDC authentication failed:", error);
    });
  }
});

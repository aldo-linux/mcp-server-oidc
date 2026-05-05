import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const MCP_SERVER_URL =
  process.env.MCP_SERVER_URL ?? "http://localhost:3000/mcp";

const client = new Client(
  {
    name: "users-mcp-client",
    version: "1.0.0",
  },
  {
    capabilities: {},
  }
);

const main = async (): Promise<void> => {
  const transport = new StreamableHTTPClientTransport(new URL(MCP_SERVER_URL));

  await client.connect(transport);

  console.log(`Connected to MCP server at ${MCP_SERVER_URL}`);

  const tools = await client.listTools();
  console.log("Available MCP tools:");
  console.log(JSON.stringify(tools, null, 2));

  const listResult = await client.callTool({
    name: "list-users",
    arguments: {},
  });
  console.log("\nlist-users response:");
  console.log(JSON.stringify(listResult, null, 2));

  const createResult = await client.callTool({
    name: "create-user",
    arguments: {
      name: "Frank Miller",
      email: "frank@example.com",
      role: "viewer",
    },
  });
  console.log("\ncreate-user response:");
  console.log(JSON.stringify(createResult, null, 2));

  const deleteResult = await client.callTool({
    name: "delete-user",
    arguments: {
      id: 6,
    },
  });
  console.log("\ndelete-user response:");
  console.log(JSON.stringify(deleteResult, null, 2));

  await client.close();
  await transport.close();
};

main().catch((error) => {
  console.error("MCP client failed:", error);
  process.exit(1);
});

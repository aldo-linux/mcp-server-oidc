import { Tool } from "@modelcontextprotocol/sdk/types.js";

export const tools: Tool[] = [
  {
    name: "list-users",
    description: "List all users",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get-user",
    description: "Get a user by id",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "User id" },
      },
      required: ["id"],
    },
  },
  {
    name: "create-user",
    description: "Create a new user",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        role: { type: "string" },
      },
      required: ["name", "email", "role"],
    },
  },
  {
    name: "update-user",
    description: "Update an existing user",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
        name: { type: "string" },
        email: { type: "string" },
        role: { type: "string" },
      },
      required: ["id", "name", "email", "role"],
    },
  },
  {
    name: "delete-user",
    description: "Delete a user",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number" },
      },
      required: ["id"],
    },
  },
];

export const createApiRequest =
  (apiBaseUrl: string, getAccessToken?: () => Promise<string | undefined>) =>
  async (path: string, options?: RequestInit): Promise<unknown> => {
    const accessToken = getAccessToken ? await getAccessToken() : undefined;
    const headers = new Headers(options?.headers);
    headers.set("Content-Type", "application/json");
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }

    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers,
    });

    const data = await response.json();

    if (!response.ok) {
      const message =
        typeof data === "object" && data && "message" in data
          ? String(data.message)
          : "API request failed";
      throw new Error(message);
    }

    return data;
  };

export type ApiRequest = (
  path: string,
  options?: RequestInit
) => Promise<unknown>;

export const handleToolCall = async (
  toolName: string,
  args: Record<string, unknown>,
  apiRequest: ApiRequest
): Promise<{ content: Array<{ type: "text"; text: string }> }> => {
  switch (toolName) {
    case "list-users": {
      const data = await apiRequest("/users");
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
    case "get-user": {
      const data = await apiRequest(`/users/${Number(args.id)}`);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
    case "create-user": {
      const data = await apiRequest("/users", {
        method: "POST",
        body: JSON.stringify({
          name: args.name,
          email: args.email,
          role: args.role,
        }),
      });

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
    case "update-user": {
      const data = await apiRequest(`/users/${Number(args.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          name: args.name,
          email: args.email,
          role: args.role,
        }),
      });

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
    case "delete-user": {
      const data = await apiRequest(`/users/${Number(args.id)}`, {
        method: "DELETE",
      });

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
};

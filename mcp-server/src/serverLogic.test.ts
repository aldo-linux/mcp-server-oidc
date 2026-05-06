import { beforeEach, describe, expect, it, vi } from "vitest";

import { createApiRequest, handleToolCall, tools } from "./serverLogic";

describe("mcp-server tool handlers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("exports expected tool definitions", () => {
    expect(tools).toHaveLength(5);
    expect(tools.map((tool) => tool.name)).toEqual([
      "list-users",
      "get-user",
      "create-user",
      "update-user",
      "delete-user",
    ]);
  });

  it("creates API request wrapper that calls fetch correctly", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ id: 1, name: "Alice" }],
    });

    vi.stubGlobal("fetch", fetchMock);

    const apiRequest = createApiRequest("http://localhost:3001");
    const result = await apiRequest("/users");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const fetchCall = fetchMock.mock.calls[0];
    expect(fetchCall[0]).toBe("http://localhost:3001/users");
    const requestInit = fetchCall[1] as RequestInit;
    const headers = requestInit.headers as Headers;
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(result).toEqual([{ id: 1, name: "Alice" }]);
  });

  it("handles list-users call", async () => {
    const apiRequest = vi.fn().mockResolvedValue([{ id: 1 }]);

    const result = await handleToolCall("list-users", {}, apiRequest);

    expect(apiRequest).toHaveBeenCalledWith("/users");
    expect(result.content[0].type).toBe("text");
    expect(result.content[0].text).toContain('"id": 1');
  });

  it("handles create-user call with POST payload", async () => {
    const apiRequest = vi.fn().mockResolvedValue({ id: 6, name: "Frank" });

    await handleToolCall(
      "create-user",
      { name: "Frank", email: "frank@example.com", role: "viewer" },
      apiRequest
    );

    expect(apiRequest).toHaveBeenCalledWith("/users", {
      method: "POST",
      body: JSON.stringify({
        name: "Frank",
        email: "frank@example.com",
        role: "viewer",
      }),
    });
  });

  it("throws for unknown tools", async () => {
    const apiRequest = vi.fn();

    await expect(
      handleToolCall("unknown-tool", {}, apiRequest)
    ).rejects.toThrow("Unknown tool");
  });
});

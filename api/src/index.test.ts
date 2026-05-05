import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { app, resetUsers } from "./index";

describe("Users API CRUD", () => {
  beforeEach(() => {
    resetUsers();
  });

  it("returns five seeded users", async () => {
    const response = await request(app).get("/users");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(5);
    expect(response.body[0].name).toBe("Alice Johnson");
  });

  it("creates and reads a user", async () => {
    const createResponse = await request(app).post("/users").send({
      name: "Grace Hopper",
      email: "grace@example.com",
      role: "admin",
    });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.id).toBe(6);

    const getResponse = await request(app).get("/users/6");
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.email).toBe("grace@example.com");
  });

  it("updates an existing user", async () => {
    const updateResponse = await request(app).put("/users/2").send({
      name: "Bob Smith Updated",
      email: "bob.updated@example.com",
      role: "editor",
    });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.name).toBe("Bob Smith Updated");

    const getResponse = await request(app).get("/users/2");
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.email).toBe("bob.updated@example.com");
  });

  it("deletes a user", async () => {
    const deleteResponse = await request(app).delete("/users/3");
    expect(deleteResponse.status).toBe(200);

    const getResponse = await request(app).get("/users/3");
    expect(getResponse.status).toBe(404);
  });
});

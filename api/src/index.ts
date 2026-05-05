import "dotenv/config";
import express, { Request, Response } from "express";
import { createOptionalAuthMiddlewareFromEnv } from "./auth";

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(express.json());

const auth = createOptionalAuthMiddlewareFromEnv();
if (!auth.enabled) {
  console.warn(
    "OIDC validation is not configured in api. /users endpoints are running without JWT validation."
  );
}

const seedUsers = (): User[] => [
  { id: 1, name: "Alice Johnson", email: "alice@example.com", role: "admin" },
  { id: 2, name: "Bob Smith", email: "bob@example.com", role: "editor" },
  {
    id: 3,
    name: "Charlie Brown",
    email: "charlie@example.com",
    role: "viewer",
  },
  { id: 4, name: "Diana Prince", email: "diana@example.com", role: "editor" },
  { id: 5, name: "Evan Stone", email: "evan@example.com", role: "viewer" },
];

let users: User[] = seedUsers();

export const resetUsers = (): void => {
  users = seedUsers();
};

const getNextId = (): number => {
  return users.length === 0 ? 1 : Math.max(...users.map((user) => user.id)) + 1;
};

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

app.use("/users", auth.middleware);

app.get("/users", (_req: Request, res: Response) => {
  res.json(users);
});

app.get("/users/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const user = users.find((entry) => entry.id === id);

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  return res.json(user);
});

app.post("/users", (req: Request, res: Response) => {
  const { name, email, role } = req.body as Partial<User>;

  if (!name || !email || !role) {
    return res
      .status(400)
      .json({ message: "name, email, and role are required" });
  }

  const newUser: User = {
    id: getNextId(),
    name,
    email,
    role,
  };

  users.push(newUser);
  return res.status(201).json(newUser);
});

app.put("/users/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const userIndex = users.findIndex((entry) => entry.id === id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found" });
  }

  const { name, email, role } = req.body as Partial<User>;
  if (!name || !email || !role) {
    return res
      .status(400)
      .json({ message: "name, email, and role are required" });
  }

  const updatedUser: User = { id, name, email, role };
  users[userIndex] = updatedUser;

  return res.json(updatedUser);
});

app.delete("/users/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const userIndex = users.findIndex((entry) => entry.id === id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found" });
  }

  const deletedUser = users[userIndex];
  users = users.filter((entry) => entry.id !== id);

  return res.json({ message: "User deleted", user: deletedUser });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Users API listening on http://localhost:${port}`);
  });
}

import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db, now, Role, UserRow } from "../db/database";
import { conflict, unauthorized } from "../utils/errors";
import { signToken } from "../middleware/auth";

export function publicUser(user: UserRow) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
}

export function findUserById(id: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

export async function register(name: string, email: string, password: string, role: Role) {
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) throw conflict("Email already registered");
  const user: UserRow = {
    id: randomUUID(), name, email, role,
    passwordHash: await bcrypt.hash(password, 10), createdAt: now(), updatedAt: now(),
  };
  db.prepare(`INSERT INTO users (id, name, email, passwordHash, role, createdAt, updatedAt)
              VALUES (@id, @name, @email, @passwordHash, @role, @createdAt, @updatedAt)`).run(user);
  return { user: publicUser(user), token: signToken(user) };
}

export async function login(email: string, password: string) {
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as UserRow | undefined;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized("Invalid email or password");
  }
  return { user: publicUser(user), token: signToken(user) };
}

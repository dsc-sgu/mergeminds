import { createHash, randomBytes } from "node:crypto";

export const createSessionToken = () => randomBytes(32).toString("base64url");
export const hashSessionToken = (token: string) => createHash("sha256").update(token).digest();
export const isSessionToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);

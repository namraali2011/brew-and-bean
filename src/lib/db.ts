// import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing in .env.local");
}

// Neon PostgreSQL connection
export const sql = neon(databaseUrl);

// Drizzle ORM database instance
export const db = drizzle(sql);
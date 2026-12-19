import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema/index.js";

export function createDb(url: string) {
  if (url.includes("localtest.me")) {
    neonConfig.fetchEndpoint = (host) =>
      `http://${host}:4444/sql`;
    neonConfig.useSecureWebSocket = false;
  }
  return drizzle(neon(url), { schema });
}

/** The database handle services take (neon-http in production). */
export type Db = ReturnType<typeof createDb>;

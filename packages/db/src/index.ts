export * from "./client";
export * from "./schema";

// Re-exported so consumers share this package's drizzle-orm instance; a second
// copy (e.g. resolved with different peers) breaks the query-builder types.
export { and, asc, eq, gt, inArray, lt, notExists, sql } from "drizzle-orm";

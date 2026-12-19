export * from "./client";
export * from "./schema";

// Re-exported so consumers share this package's drizzle-orm instance; a second
// copy (e.g. resolved with different peers) breaks the query-builder types.
export {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  like,
  isNull,
  lt,
  ne,
  notInArray,
  notExists,
  or,
  sql,
} from "drizzle-orm";
export { alias } from "drizzle-orm/pg-core";

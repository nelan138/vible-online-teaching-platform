import { ERROR_CODES } from "#shared/auth";

/** An API failure with the fields the UI branches on. */
export class ApiError extends Error {
   constructor(
      message: string,
      readonly statusCode: number,
      readonly code: string | undefined,
      readonly issues: unknown[] | undefined,
   ) {
      super(message);
   }
}

type RawError = {
   statusCode?: number;
   status?: number;
   data?: { message?: string; statusMessage?: string; data?: { code?: string; issues?: unknown[] } };
   message?: string;
};

/** Turns a `$fetch` failure into an `ApiError` whose message the user can read. */
export function toApiError(error: unknown): ApiError {
   if (error instanceof ApiError) return error;
   const e = (error ?? {}) as RawError;
   const body = e.data;
   return new ApiError(
      body?.message || body?.statusMessage || e.message || "Something went wrong.",
      e.statusCode ?? e.status ?? 0,
      body?.data?.code,
      body?.data?.issues,
   );
}

export type Fetcher = <T>(url: string, options?: Record<string, unknown>) => Promise<T>;

/**
 * ADR-003 section 4: a 401 triggers one shared refresh per tab (concurrent
 * callers wait for the same promise), a lost race (`REFRESH_RACE`) retries the
 * refresh once, and the original request is then retried once.
 * `/api/auth/*` is never retried, and a revoked session goes straight to sign-in.
 */
export function createApiClient(fetcher: Fetcher, onUser: (user: unknown) => boolean | void) {
   async function send<T>(url: string, options?: Record<string, unknown>): Promise<T> {
      try {
         return await fetcher<T>(url, options);
      } catch (error) {
         throw toApiError(error);
      }
   }

   let inflight: Promise<boolean> | null = null;

   function refresh(): Promise<boolean> {
      inflight ??= (async () => {
         for (let attempt = 0; attempt < 2; attempt++) {
            try {
               const { user } = await send<{ user: unknown }>("/api/auth/refresh", { method: "POST" });
               // A different account may have signed in from another tab. Never replay its predecessor's request.
               return onUser(user) !== false;
            } catch (error) {
               if (error instanceof ApiError && error.code === ERROR_CODES.REFRESH_RACE && attempt === 0) continue;
               if (!(error instanceof ApiError) || error.statusCode !== 401) throw error;
               onUser(null);
               return false;
            }
         }
         return false;
      })().finally(() => {
         inflight = null;
      });
      return inflight;
   }

   async function api<T = unknown>(url: string, options?: Record<string, unknown>): Promise<T> {
      try {
         return await send<T>(url, options);
      } catch (error) {
         if (!(error instanceof ApiError) || error.statusCode !== 401 || url.startsWith("/api/auth/")) {
            throw error;
         }
         if (error.code === ERROR_CODES.SESSION_REVOKED) {
            onUser(null);
            throw error;
         }
         if (!await refresh()) throw error;
         try {
            return await send<T>(url, options);
         } catch (retryError) {
            if (retryError instanceof ApiError && retryError.statusCode === 401) onUser(null);
            throw retryError;
         }
      }
   }

   return { api, refresh };
}

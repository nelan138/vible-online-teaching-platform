import type { FetchOptions } from "ofetch";

type RawError = {
   statusCode?: number;
   status?: number;
   data?: { message?: string; statusMessage?: string; data?: { code?: string; issues?: unknown[] } };
   message?: string;
};

function toApiError(error: unknown): ApiError {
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

/**
 * ADR-003 section 4: every request carries `X-Requested-With`; a 401 triggers one
 * shared refresh per tab, after which the original request is retried once.
 * Only used in the browser, where the cookie jar attaches the session.
 */
export default defineNuxtPlugin(() => {
   const user = useState<User | null>("auth-user", () => null);

   const raw = $fetch.create({ headers: { "X-Requested-With": "XMLHttpRequest" } });

   async function send<T>(url: string, options?: FetchOptions<"json">): Promise<T> {
      try {
         return (await raw<T>(url, options as never)) as T;
      } catch (error) {
         throw toApiError(error);
      }
   }

   let inflight: Promise<boolean> | null = null;

   /** One in-flight refresh per tab; a lost race (REFRESH_RACE) is retried once. */
   function refresh(): Promise<boolean> {
      inflight ??= (async () => {
         for (let attempt = 0; attempt < 2; attempt++) {
            try {
               const result = await send<{ user: User }>("/api/auth/refresh", { method: "POST" });
               user.value = result.user;
               return true;
            } catch (error) {
               if (error instanceof ApiError && error.code === "REFRESH_RACE" && attempt === 0) continue;
               user.value = null;
               return false;
            }
         }
         return false;
      })().finally(() => {
         inflight = null;
      });
      return inflight;
   }

   async function api<T = unknown>(url: string, options?: FetchOptions<"json">): Promise<T> {
      try {
         return await send<T>(url, options);
      } catch (error) {
         const retryable = error instanceof ApiError
            && error.statusCode === 401
            && error.code !== "SESSION_REVOKED"
            && !url.startsWith("/api/auth/");
         if (!retryable) throw error;
         if (await refresh()) return send<T>(url, options);
         throw error;
      }
   }

   return { provide: { api, refreshSession: refresh } };
});

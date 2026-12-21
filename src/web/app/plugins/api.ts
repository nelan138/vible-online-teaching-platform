import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from "#shared/auth";
import type { Fetcher } from "~/utils/apiClient";

/**
 * Every request carries `X-Requested-With` (ADR-003 section 3); the retry logic
 * lives in `createApiClient`. Only used in the browser, where the cookie jar
 * attaches the session.
 */
export default defineNuxtPlugin(() => {
   const user = useState<User | null>("auth-user", () => null);
   const raw = $fetch.create({ retry: 0, headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE } }) as unknown as Fetcher;
   const { api, refresh } = createApiClient(raw, (next) => {
      const updated = next as User | null;
      const previousId = user.value?.id;
      user.value = updated;
      if (import.meta.client && previousId && updated?.id !== previousId) {
         // Discard the previous session's Pinia state and pending page actions.
         const { pathname, search, hash } = window.location;
         const redirect = encodeURIComponent(pathname + search + hash);
         window.location.replace(updated ? "/user/dashboard" : `/account/login?redirect=${redirect}`);
         return false;
      }
   });
   return { provide: { api, refreshSession: refresh } };
});

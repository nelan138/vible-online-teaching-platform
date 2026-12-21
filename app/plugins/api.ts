import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from "#shared/auth";
import type { Fetcher } from "~/utils/apiClient";

/**
 * Every request carries `X-Requested-With` (ADR-003 section 3); the retry logic
 * lives in `createApiClient`. Only used in the browser, where the cookie jar
 * attaches the session.
 */
export default defineNuxtPlugin(() => {
   const user = useState<User | null>("auth-user", () => null);
   const raw = $fetch.create({ headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE } }) as unknown as Fetcher;
   const { api, refresh } = createApiClient(raw, (next) => {
      user.value = next as User | null;
   });
   return { provide: { api, refreshSession: refresh } };
});

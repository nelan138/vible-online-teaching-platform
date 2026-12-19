declare module "vue-router" {
   interface RouteMeta {
      user: User;
   }
}

const PUBLIC_PATHS = ["/", "/account/login", "/account/register"];

export default defineNuxtRouteMiddleware(async (to) => {
   // Authenticated areas are client-rendered (routeRules), so the cookie jar is the browser's.
   if (import.meta.server) return;

   const user = useState<User | null>("auth-user", () => null);
   const { $api, $refreshSession } = useNuxtApp();
   const isPublic = PUBLIC_PATHS.includes(to.path);

   // Public pages probe the session once per page load, not on every navigation.
   const probed = useState("auth-probed", () => false);

   if (!user.value && !(isPublic && probed.value)) {
      probed.value = true;
      try {
         user.value = await $api<User>("/api/auth/me");
      } catch {
         // The shared refresh runs once; only then do we give up (ADR-003).
         await $refreshSession();
      }
   }

   if (user.value) {
      if (to.path.startsWith("/account/")) return navigateTo(safeRedirect(to.query.redirect));
      to.meta.user = user.value;
      return;
   }

   if (!isPublic) return navigateTo({ path: "/account/login", query: { redirect: to.fullPath } });
});

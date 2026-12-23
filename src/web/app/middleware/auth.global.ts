declare module "vue-router" {
   interface RouteMeta {
      user: User;
      teacherOnly?: boolean;
   }
}

const PUBLIC_PATHS = ["/", "/account/login", "/account/register"];

export default defineNuxtRouteMiddleware(async (to) => {
   // Authenticated areas are client-rendered (routeRules), so the cookie jar is the browser's.
   if (import.meta.server) return;

   const user = useState<User | null>("auth-user", () => null);
   const { $api, $refreshSession, isHydrating, hooks } = useNuxtApp();
   const isPublic = PUBLIC_PATHS.includes(to.path);

   // Public pages probe the session once per page load, not on every navigation.
   const probed = useState("auth-probed", () => false);

   if (!user.value && !(isPublic && probed.value)) {
      probed.value = true;
      try {
         user.value = await $api<User>("/api/auth/me");
      } catch (error) {
         if (error instanceof ApiError && error.statusCode === 401) {
            try {
               await $refreshSession();
            } catch (refreshError) {
               // A failed background probe must leave the login and registration forms available.
               if (!isPublic) throw refreshError;
            }
         } else if (!isPublic) {
            throw error;
         }
      }
   }

   if (to.path === "/") {
      const destination = user.value ? "/user/dashboard" : "/account/login";
      if (!isHydrating) return navigateTo(destination);

      // Hydrate the server-rendered loading screen before replacing it.
      hooks.hookOnce("app:mounted", async () => {
         await navigateTo(destination, { replace: true });
      });
      return;
   }

   if (user.value) {
      if (to.path.startsWith("/account/")) return navigateTo(safeRedirect(to.query.redirect));
      if (to.meta.teacherOnly && user.value.role !== "teacher") {
         return navigateTo(`/courses/${to.params.courseId}`, { replace: true });
      }
      to.meta.user = user.value;
      return;
   }

   if (!isPublic) return navigateTo({ path: "/account/login", query: { redirect: to.fullPath } });
});

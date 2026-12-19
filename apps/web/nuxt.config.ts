export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: false },
  modules: ["@nuxt/ui", "@nuxt/image", "@pinia/nuxt", "nitro-cloudflare-dev"],
  css: ["~/assets/css/main.css"],
  fonts: {
    families: [{ name: "Kalam", provider: "none" }],
  },
  // The signed-in app is client-rendered: the browser's cookie jar carries the
  // session and refresh happens in the browser (ADR-003). Account pages stay SSR.
  routeRules: {
    "/user/**": { ssr: false },
    "/courses/**": { ssr: false },
  },
  nitro: {
    preset: "cloudflare-pages",
  },
  // Overridden at runtime by NUXT_DATABASE_URL, NUXT_JWT_SECRET,
  // NUXT_JWT_SECRET_PREVIOUS and NUXT_PUBLIC_APP_ORIGIN.
  runtimeConfig: {
    databaseUrl: "",
    jwtSecret: "",
    jwtSecretPrevious: "",
    public: { appOrigin: "http://localhost:3000" },
  },
  typescript: {
    strict: true,
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: true,
      },
    },
  },
});

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: false },
  modules: ["nitro-cloudflare-dev"],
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

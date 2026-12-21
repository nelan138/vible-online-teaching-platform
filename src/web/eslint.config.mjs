import js from "@eslint/js";
import vue from "eslint-plugin-vue";
import tseslint from "typescript-eslint";

export default [
  { ignores: ["**/.nuxt/**", "**/.output/**", "**/.wrangler/**", "dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs["flat/essential"],
  {
    files: ["**/*.vue"],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // TypeScript checks identifiers against Nuxt's generated auto-imports.
      "no-undef": "off",
      "vue/multi-word-component-names": "off",
    },
  },
];

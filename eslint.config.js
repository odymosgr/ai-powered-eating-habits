// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const eslintPluginPrettierRecommended = require("eslint-plugin-prettier/recommended");

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ["dist/*", "expo-env.d.ts"],
  },
  {
    // Only src/lib/ talks to Supabase (tech-stack.md §5)
    ignores: ["src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@supabase/supabase-js",
              message:
                "Import from @/lib instead: only src/lib/ talks to Supabase.",
            },
          ],
        },
      ],
    },
  },
  {
    // Features stay apart, and nothing but routes imports them (tech-stack.md §5).
    // A separate rule from the one above, so neither overrides the other.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/app/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*", "../*"],
              message:
                "Import from @/lib, @/shared or @/components/ui, or with ./ inside your own feature.",
            },
          ],
        },
      ],
    },
  },
  {
    // A feature's components/ reaches its own feature with ../, never further.
    files: ["src/features/*/components/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features/*", "../../*"],
              message:
                "Import from @/lib, @/shared or @/components/ui, or with ../ from your own feature's components/.",
            },
          ],
        },
      ],
    },
  },
]);

import { FlatCompat } from "@eslint/eslintrc";
import js from "@eslint/js";
import storybook from "eslint-plugin-storybook";

const compat = new FlatCompat({ recommendedConfig: js.configs.recommended });
export default [
  { files: ["**/*.{ts,tsx,mjs,js}"] },
  ...compat.config({
    settings: {
      react: {
        version: "detect",
      },
    },
    env: {
      browser: true,
      node: true,
      jest: true,
    },
    ignorePatterns: [
      "**/dist/**",
      "**/cdn-dist/**",
      "**/react-dist/**",
      "__generated__**",
    ],
    parser: "@typescript-eslint/parser",
    extends: [
      "eslint:recommended",
      "plugin:@typescript-eslint/eslint-recommended",
      "plugin:@typescript-eslint/recommended",
      "plugin:jsx-a11y/recommended",
      "plugin:react/recommended",
      "plugin:react-hooks/recommended",
      "prettier",
    ],
    overrides: [],
    plugins: ["@typescript-eslint", "jsx-a11y", "import"],
    rules: {
      "@typescript-eslint/no-explicit-any": 0,
      "@typescript-eslint/no-non-null-assertion": 0,
      "react/display-name": 0,
      "react/react-in-jsx-scope": 0,
      "react/prop-types": 0,
      "react-hooks/exhaustive-deps": 0,
    },
  }),
  ...storybook.configs["flat/recommended"],
  // Storybook 8 only exports story types from the renderer package.
  {
    files: ["src/stories/*.stories.tsx"],
    rules: { "storybook/no-renderer-packages": "off" },
  },
];

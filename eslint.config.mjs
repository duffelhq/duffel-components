import { fixupPluginRules } from "@eslint/compat";
import js from "@eslint/js";
import ts from "@typescript-eslint/eslint-plugin";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import hooks from "eslint-plugin-react-hooks";
import storybook from "eslint-plugin-storybook";
import globals from "globals";

export default [
  {
    ignores: [
      "**/dist/**",
      "**/cdn-dist/**",
      "**/react-dist/**",
      "__generated__**",
      ".yarn/**",
      ".pnp.*",
    ],
  },
  js.configs.recommended,
  ...ts.configs["flat/recommended"],
  {
    files: ["**/*.{ts,tsx,mjs,js}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.jest },
    },
    settings: { react: { version: "detect" } },
    plugins: {
      "jsx-a11y": fixupPluginRules(jsxA11y),
      react: fixupPluginRules(react),
      "react-hooks": hooks,
    },
    rules: {
      ...jsxA11y.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...hooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-expressions": [
        "error",
        { allowShortCircuit: true },
      ],
      "@typescript-eslint/no-require-imports": [
        "error",
        { allow: ["\\.json$"] },
      ],
      "@typescript-eslint/no-empty-function": "error",
      "@typescript-eslint/no-explicit-any": 0,
      "@typescript-eslint/no-non-null-assertion": 0,
      "react/display-name": 0,
      "react/react-in-jsx-scope": 0,
      "react/prop-types": 0,
      "react-hooks/exhaustive-deps": 0,
    },
  },
  {
    files: ["config/*.js"],
    languageOptions: { sourceType: "commonjs" },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  prettier,
  ...storybook.configs["flat/recommended"],
];

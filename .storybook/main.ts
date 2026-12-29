import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { StorybookConfig } from "@storybook/react-webpack5";
import TsconfigPathsPlugin from "tsconfig-paths-webpack-plugin";

// Resolve addon roots through Yarn Plug'n'Play.
const resolvePackage = (name: string) =>
  dirname(createRequire(import.meta.url).resolve(name + "/package.json"));

const config: StorybookConfig = {
  stories: ["../src/stories/*.stories.@(js|jsx|ts|tsx)"],

  addons: [
    resolvePackage("@storybook/addon-links"),
    resolvePackage("@storybook/addon-docs"),
    resolvePackage("@storybook/addon-webpack5-compiler-swc"),
    resolvePackage("@chromatic-com/storybook"),
  ],

  framework: {
    name: "@storybook/react-webpack5",
    options: {},
  },

  docs: {},

  webpackFinal: (config) => {
    // Ensure that Storybook can handle aliased imports like '@lib'
    config.resolve = {
      ...config.resolve,
      plugins: [
        ...(config.resolve?.plugins || []),
        new TsconfigPathsPlugin({
          extensions: config.resolve?.extensions,
        }),
      ],
    };
    return config;
  },

  typescript: {
    reactDocgen: "react-docgen-typescript",
  },
};
export default config;

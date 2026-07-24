import type { StorybookConfig } from "@storybook/nextjs-vite";
import { storybookMockServerActions } from "@akfm/vite-plugin-storybook-mock-server-actions";

const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-vitest"],
  viteFinal: async (viteConfig) => {
    viteConfig.plugins ??= [];
    viteConfig.plugins.push(storybookMockServerActions());
    return viteConfig;
  },
};

export default config;

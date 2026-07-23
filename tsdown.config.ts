import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/runtime/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  platform: "node",
  deps: {
    neverBundle: ["vite", "storybook", /^storybook\//],
  },
});

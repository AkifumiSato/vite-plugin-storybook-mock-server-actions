import type { Preview } from "@storybook/nextjs-vite";
import { withServerFunctionMocks } from "@akfm/vite-plugin-storybook-mock-server-functions/runtime";

const preview: Preview = {
  decorators: [withServerFunctionMocks],
  parameters: {
    nextjs: {
      appDirectory: true,
    },
  },
};

export default preview;

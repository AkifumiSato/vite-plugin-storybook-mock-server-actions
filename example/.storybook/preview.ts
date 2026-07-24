import type { Preview } from "@storybook/nextjs-vite";
import { withServerActionMocks } from "@akfm/vite-plugin-storybook-mock-server-actions/runtime";

const preview: Preview = {
  decorators: [withServerActionMocks],
  parameters: {
    nextjs: {
      appDirectory: true,
    },
  },
};

export default preview;

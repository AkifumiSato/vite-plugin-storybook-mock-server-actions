import type { DecoratorFunction } from "storybook/internal/csf";
import {
  applyServerActionOverrides,
  resetServerActionMocks,
  type ServerActionOverrides,
} from "./registry";

export const withServerActionMocks: DecoratorFunction = (story, context) => {
  resetServerActionMocks();
  const parameters = context.parameters as { serverActions?: ServerActionOverrides };
  applyServerActionOverrides(parameters.serverActions);
  return story();
};

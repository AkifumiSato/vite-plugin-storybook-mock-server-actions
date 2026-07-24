import type { DecoratorFunction } from "storybook/internal/csf";
import {
  applyServerFunctionOverrides,
  resetServerFunctionMocks,
  type ServerFunctionOverrides,
} from "./registry";

export const withServerFunctionMocks: DecoratorFunction = (story, context) => {
  resetServerFunctionMocks();
  const parameters = context.parameters as { serverFunctions?: ServerFunctionOverrides };
  applyServerFunctionOverrides(parameters.serverFunctions);
  return story();
};

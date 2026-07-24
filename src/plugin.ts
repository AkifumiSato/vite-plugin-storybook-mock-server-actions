import path from "node:path";
import { createFilter } from "@rollup/pluginutils";
import type { FilterPattern } from "@rollup/pluginutils";
import type { Plugin } from "vite";
import { analyze, mayContainUseServerDirective } from "./analyze";
import { codegen } from "./codegen";

export interface StorybookMockServerFunctionsOptions {
  include?: FilterPattern;
  exclude?: FilterPattern;
}

const DEFAULT_INCLUDE = [/\.[jt]sx?$/];
const DEFAULT_EXCLUDE = [/node_modules/];

export function storybookMockServerFunctions(
  options: StorybookMockServerFunctionsOptions = {},
): Plugin {
  const filter = createFilter(
    options.include ?? DEFAULT_INCLUDE,
    options.exclude ?? DEFAULT_EXCLUDE,
  );

  return {
    name: "storybook-mock-server-functions",
    enforce: "pre",
    transform(code, id) {
      if (!filter(id)) return;
      if (!mayContainUseServerDirective(code)) return;

      const moduleId = toModuleId(id);
      const targets = analyze(code, moduleId);
      if (targets.length === 0) return;

      const { code: transformedCode, map } = codegen(code, targets);
      return { code: transformedCode, map };
    },
  };
}

function toModuleId(id: string): string {
  const withoutQuery = id.split("?")[0] ?? id;
  return path.relative(process.cwd(), withoutQuery).split(path.sep).join("/");
}

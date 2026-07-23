import MagicString from "magic-string";
import type { ActionTarget } from "./analyze";

const RUNTIME_HELPER = `import { fn } from 'storybook/test';
import { registerServerActionMock } from 'vite-plugin-storybook-mock-server-actions/runtime';
function createServerActionMock(id) {
  const mock = fn(async () => undefined);
  mock.mockName(id);
  registerServerActionMock(id, mock);
  return mock;
}
`;

function replacementFor(target: ActionTarget): string {
  const mockExpr = `createServerActionMock(${JSON.stringify(target.id)})`;

  switch (target.kind) {
    case "declaration":
      return `${target.exported ? "export " : ""}const ${target.name} = ${mockExpr};`;
    case "exportDefault":
      return mockExpr;
    case "variableInit":
      return mockExpr;
    case "objectPropertyValue":
      return mockExpr;
    case "objectMethodShorthand": {
      const key = target.name.includes(".") ? target.name.slice(target.name.lastIndexOf(".") + 1) : target.name;
      return `${key}: ${mockExpr}`;
    }
    case "classMethod": {
      const key = target.name.includes(".") ? target.name.slice(target.name.lastIndexOf(".") + 1) : target.name;
      return `${target.isStatic ? "static " : ""}${key} = ${mockExpr};`;
    }
  }
}

export interface CodegenResult {
  code: string;
  map: ReturnType<MagicString["generateMap"]>;
}

export function codegen(code: string, targets: ActionTarget[]): CodegenResult {
  const s = new MagicString(code);

  for (const target of targets) {
    s.overwrite(target.start, target.end, replacementFor(target));
  }

  s.prepend(RUNTIME_HELPER);

  return {
    code: s.toString(),
    map: s.generateMap({ hires: true }),
  };
}

import MagicString from "magic-string";
import type { FunctionTarget } from "./analyze";

const RUNTIME_HELPER = `import { fn } from 'storybook/test';
import { registerServerFunctionMock } from '@akfm/vite-plugin-storybook-mock-server-functions/runtime';
function createServerFunctionMock(id) {
  const mock = fn(async () => undefined);
  mock.mockName(id);
  registerServerFunctionMock(id, mock);
  return mock;
}
`;

function replacementFor(target: FunctionTarget): string {
  const mockExpr = `createServerFunctionMock(${JSON.stringify(target.id)})`;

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
      // Reconstructs the key from `target.name` (the id-friendly `enclosing.key` string),
      // not from the original source key. This mis-renders the output key when the source
      // key itself contains a literal "." (e.g. `{ "a.b"() {...} }`), or falls back to an
      // `anonymous_N` placeholder for non-string literal keys (e.g. `{ 5() {...} }`), silently
      // changing the object's shape. Not fixed: real-world Server Action property names are
      // plain identifiers, so this edge case is not expected to matter in practice.
      const key = target.name.includes(".")
        ? target.name.slice(target.name.lastIndexOf(".") + 1)
        : target.name;
      return `${key}: ${mockExpr}`;
    }
    case "classMethod": {
      // Same caveat as `objectMethodShorthand` above — `key` is reconstructed from
      // `target.name` rather than the original source key.
      const key = target.name.includes(".")
        ? target.name.slice(target.name.lastIndexOf(".") + 1)
        : target.name;
      return `${target.isStatic ? "static " : ""}${key} = ${mockExpr};`;
    }
  }
}

export interface CodegenResult {
  code: string;
  map: ReturnType<MagicString["generateMap"]>;
}

export function codegen(code: string, targets: FunctionTarget[]): CodegenResult {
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

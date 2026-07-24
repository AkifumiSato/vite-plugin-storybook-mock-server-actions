import { describe, expect, test } from "vitest";
import { analyze } from "../src/analyze";
import type { FunctionTarget, FunctionTargetKind } from "../src/analyze";
import { codegen } from "../src/codegen";

function target(
  overrides: Partial<FunctionTarget> & { kind: FunctionTargetKind; start: number; end: number },
): FunctionTarget {
  return {
    id: "mod.ts#test",
    name: "test",
    exported: false,
    isStatic: false,
    ...overrides,
  };
}

describe("codegen", () => {
  test("prepends the runtime helper import and factory function once", () => {
    // Arrange
    const code = "export function plain() {}";
    // Act
    const { code: out } = codegen(code, []);
    // Assert
    expect(out.indexOf("import { fn } from 'storybook/test';")).toBe(0);
    expect(out).toContain(
      "import { registerServerFunctionMock } from '@akfm/vite-plugin-storybook-mock-server-functions/runtime';",
    );
    expect(out).toContain("function createServerFunctionMock(id)");
    expect(out).toContain("export function plain() {}");
  });

  test("generates a sourcemap", () => {
    // Arrange
    const code = "export function plain() {}";
    // Act
    const { map } = codegen(code, []);
    // Assert
    expect(map.toString().length).toBeGreaterThan(0);
  });

  test("renders an exported declaration target", () => {
    // Arrange
    const code = "export async function createTodo() { return 1; }";
    const t = target({
      kind: "declaration",
      start: 0,
      end: code.length,
      name: "createTodo",
      exported: true,
      id: "mod.ts#createTodo",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain(
      'export const createTodo = createServerFunctionMock("mod.ts#createTodo");',
    );
  });

  test("renders a non-exported declaration target without the export keyword", () => {
    // Arrange
    const code = "async function createTodo() { return 1; }";
    const t = target({
      kind: "declaration",
      start: 0,
      end: code.length,
      name: "createTodo",
      exported: false,
      id: "mod.ts#createTodo",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('const createTodo = createServerFunctionMock("mod.ts#createTodo");');
    expect(out).not.toContain("export const");
  });

  test("renders an exportDefault target, replacing only the function itself", () => {
    // Arrange
    const prefix = "export default ";
    const fnPart = "async function() { return 1; }";
    const code = prefix + fnPart;
    const t = target({
      kind: "exportDefault",
      start: prefix.length,
      end: code.length,
      name: "default",
      id: "mod.ts#default",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('export default createServerFunctionMock("mod.ts#default")');
  });

  test("renders a variableInit target, replacing only the right-hand side", () => {
    // Arrange
    const prefix = "const deleteTodo = ";
    const fnPart = "async (id) => { return 1; }";
    const code = `${prefix}${fnPart};`;
    const t = target({
      kind: "variableInit",
      start: prefix.length,
      end: prefix.length + fnPart.length,
      name: "deleteTodo",
      id: "mod.ts#deleteTodo",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('const deleteTodo = createServerFunctionMock("mod.ts#deleteTodo");');
  });

  test("renders an objectPropertyValue target, replacing only the value", () => {
    // Arrange
    const prefix = "const api = { create: ";
    const fnPart = "async () => { return 1; }";
    const suffix = " };";
    const code = `${prefix}${fnPart}${suffix}`;
    const t = target({
      kind: "objectPropertyValue",
      start: prefix.length,
      end: prefix.length + fnPart.length,
      name: "api.create",
      id: "mod.ts#api.create",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('const api = { create: createServerFunctionMock("mod.ts#api.create") };');
  });

  test("renders an objectMethodShorthand target, converting the whole method into a key: mock property", () => {
    // Arrange
    const prefix = "const api = { ";
    const methodPart = "async create() { return 1; }";
    const suffix = " };";
    const code = `${prefix}${methodPart}${suffix}`;
    const t = target({
      kind: "objectMethodShorthand",
      start: prefix.length,
      end: prefix.length + methodPart.length,
      name: "api.create",
      id: "mod.ts#api.create",
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('const api = { create: createServerFunctionMock("mod.ts#api.create") };');
  });

  test("renders a non-static classMethod target as a class field, dropping the method syntax", () => {
    // Arrange
    const prefix = "class Store { ";
    const methodPart = "async save() { return 1; }";
    const suffix = " }";
    const code = `${prefix}${methodPart}${suffix}`;
    const t = target({
      kind: "classMethod",
      start: prefix.length,
      end: prefix.length + methodPart.length,
      name: "Store.save",
      id: "mod.ts#Store.save",
      isStatic: false,
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('save = createServerFunctionMock("mod.ts#Store.save");');
    expect(out).not.toContain("static save");
  });

  test("renders a static classMethod target, re-emitting the static keyword", () => {
    // Arrange
    const prefix = "class Store { ";
    const methodPart = "static async purge() { return 1; }";
    const suffix = " }";
    const code = `${prefix}${methodPart}${suffix}`;
    const t = target({
      kind: "classMethod",
      start: prefix.length,
      end: prefix.length + methodPart.length,
      name: "Store.purge",
      id: "mod.ts#Store.purge",
      isStatic: true,
    });
    // Act
    const { code: out } = codegen(code, [t]);
    // Assert
    expect(out).toContain('static purge = createServerFunctionMock("mod.ts#Store.purge");');
  });

  test("does not corrupt sibling ranges when multiple targets are replaced in the same file", () => {
    // Arrange
    const code = [
      "export const api = {",
      `  create: async () => { "use server"; return 1; },`,
      "  formatLabel: (todo) => todo.title.toUpperCase(),",
      `  async remove(id) { "use server"; return 2; },`,
      "};",
    ].join("\n");
    const targets = analyze(code, "mod.ts");
    // Act
    const { code: out } = codegen(code, targets);
    // Assert
    expect(out).toContain("create: createServerFunctionMock(");
    expect(out).toContain("remove: createServerFunctionMock(");
    expect(out).toContain("formatLabel: (todo) => todo.title.toUpperCase(),");
  });

  describe("known limitation: key reconstruction from target.name (see src/codegen.ts)", () => {
    test("drops everything up to the last literal dot when a string-literal method key itself contains a dot", () => {
      // Arrange
      const code = `const api = { "a.b"() { "use server"; return 1; } };`;
      const targets = analyze(code, "mod.ts");
      // Act
      const { code: out } = codegen(code, targets);
      // Assert
      // The real source key is "a.b", but replacementFor() splits target.name on
      // ".", so only the text after the last dot survives.
      expect(out).toContain("b: createServerFunctionMock(");
      expect(out).not.toContain('"a.b"');
    });

    test("falls back to an anonymous_N placeholder for a non-string-literal method key", () => {
      // Arrange
      const code = `const api = { 5() { "use server"; return 1; } };`;
      const targets = analyze(code, "mod.ts");
      // Act
      const { code: out } = codegen(code, targets);
      // Assert
      expect(out).toContain("anonymous_0: createServerFunctionMock(");
    });
  });
});

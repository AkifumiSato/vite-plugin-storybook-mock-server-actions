import type { Plugin } from "vite";
import { describe, expect, test } from "vitest";
import { storybookMockServerFunctions } from "../src/plugin";

async function callTransform(plugin: Plugin, code: string, id: string) {
  const hook = plugin.transform;
  const handler = typeof hook === "function" ? hook : hook?.handler;
  if (!handler) throw new Error("plugin has no transform hook");
  return await handler.call({} as never, code, id, undefined);
}

describe("storybookMockServerFunctions plugin", () => {
  test("has the expected name and runs before other plugins", () => {
    // Arrange & Act
    const plugin = storybookMockServerFunctions();
    // Assert
    expect(plugin.name).toBe("storybook-mock-server-functions");
    expect(plugin.enforce).toBe("pre");
  });

  test(`leaves files without "use server" untouched`, async () => {
    // Arrange
    const code = `export function plain() { return 1; }`;
    // Act
    const result = await callTransform(
      storybookMockServerFunctions(),
      code,
      "/project/src/plain.ts",
    );
    // Assert
    expect(result).toBeUndefined();
  });

  test("leaves excluded files untouched even if they contain the directive", async () => {
    // Arrange
    const code = `"use server";\nexport async function createTodo() { return 1; }`;
    // Act
    const result = await callTransform(
      storybookMockServerFunctions(),
      code,
      "/project/node_modules/pkg/actions.ts",
    );
    // Assert
    expect(result).toBeUndefined();
  });

  test(`transforms a module-level "use server" file into mock exports`, async () => {
    // Arrange
    const code = `"use server";\nexport async function createTodo(formData) { return { ok: true }; }`;
    // Act
    const result = await callTransform(
      storybookMockServerFunctions(),
      code,
      "/project/src/actions/todo.ts",
    );
    // Assert
    expect(result).toBeDefined();
    const output = typeof result === "string" ? result : result?.code;
    expect(output).toContain("import { fn } from 'storybook/test';");
    expect(output).toContain("registerServerFunctionMock");
    expect(output).toContain("export const createTodo = createServerFunctionMock(");
    expect(output).not.toContain("return { ok: true };");
  });

  test("only replaces the member carrying its own directive, leaving siblings intact", async () => {
    // Arrange
    const code = [
      "export const api = {",
      `  create: async () => { "use server"; return 1; },`,
      "  formatLabel: (todo) => todo.title.toUpperCase(),",
      "};",
    ].join("\n");
    // Act
    const result = await callTransform(
      storybookMockServerFunctions(),
      code,
      "/project/src/actions/api.ts",
    );
    // Assert
    expect(result).toBeDefined();
    const output = typeof result === "string" ? result : result?.code;
    expect(output).toContain("create: createServerFunctionMock(");
    expect(output).toContain("formatLabel: (todo) => todo.title.toUpperCase(),");
  });

  test("respects custom include/exclude filters", async () => {
    // Arrange
    const code = `"use server";\nexport async function createTodo() { return 1; }`;
    const plugin = storybookMockServerFunctions({ include: [/\.actions\.ts$/] });
    // Act
    const excludedResult = await callTransform(plugin, code, "/project/src/todo.ts");
    const includedResult = await callTransform(plugin, code, "/project/src/todo.actions.ts");
    // Assert
    expect(excludedResult).toBeUndefined();
    expect(includedResult).toBeDefined();
  });

  test("leaves a file that mentions the directive but fails to parse untouched, instead of throwing", async () => {
    // Arrange
    const code = `"use server";\nexport function broken( { return 1; }`;
    // Act
    const result = await callTransform(
      storybookMockServerFunctions(),
      code,
      "/project/src/actions/broken.ts",
    );
    // Assert
    expect(result).toBeUndefined();
  });
});

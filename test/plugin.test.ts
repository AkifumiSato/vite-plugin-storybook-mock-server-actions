import type { Plugin } from "vite";
import { describe, expect, it } from "vitest";
import { storybookMockServerActions } from "../src/plugin";

async function callTransform(plugin: Plugin, code: string, id: string) {
  const hook = plugin.transform;
  const handler = typeof hook === "function" ? hook : hook?.handler;
  if (!handler) throw new Error("plugin has no transform hook");
  return await handler.call({} as never, code, id, undefined);
}

describe("storybookMockServerActions plugin", () => {
  it("has the expected name and runs before other plugins", () => {
    const plugin = storybookMockServerActions();
    expect(plugin.name).toBe("storybook-mock-server-actions");
    expect(plugin.enforce).toBe("pre");
  });

  it("leaves files without 'use server' untouched", async () => {
    const code = `export function plain() { return 1; }`;
    const result = await callTransform(storybookMockServerActions(), code, "/project/src/plain.ts");
    expect(result).toBeUndefined();
  });

  it("leaves excluded files untouched even if they contain the directive", async () => {
    const code = `'use server';\nexport async function createTodo() { return 1; }`;
    const result = await callTransform(storybookMockServerActions(), code, "/project/node_modules/pkg/actions.ts");
    expect(result).toBeUndefined();
  });

  it("transforms a module-level 'use server' file into mock exports", async () => {
    const code = `'use server';\nexport async function createTodo(formData) { return { ok: true }; }`;
    const result = await callTransform(storybookMockServerActions(), code, "/project/src/actions/todo.ts");
    expect(result).toBeDefined();
    const output = typeof result === "string" ? result : result?.code;
    expect(output).toContain("import { fn } from 'storybook/test';");
    expect(output).toContain("registerServerActionMock");
    expect(output).toContain("export const createTodo = createServerActionMock(");
    expect(output).not.toContain("return { ok: true };");
  });

  it("only replaces the member carrying its own directive, leaving siblings intact", async () => {
    const code = [
      "export const api = {",
      "  create: async () => { 'use server'; return 1; },",
      "  formatLabel: (todo) => todo.title.toUpperCase(),",
      "};",
    ].join("\n");
    const result = await callTransform(storybookMockServerActions(), code, "/project/src/actions/api.ts");
    expect(result).toBeDefined();
    const output = typeof result === "string" ? result : result?.code;
    expect(output).toContain("create: createServerActionMock(");
    expect(output).toContain("formatLabel: (todo) => todo.title.toUpperCase(),");
  });

  it("respects custom include/exclude filters", async () => {
    const code = `'use server';\nexport async function createTodo() { return 1; }`;
    const plugin = storybookMockServerActions({ include: [/\.actions\.ts$/] });
    expect(await callTransform(plugin, code, "/project/src/todo.ts")).toBeUndefined();
    expect(await callTransform(plugin, code, "/project/src/todo.actions.ts")).toBeDefined();
  });
});

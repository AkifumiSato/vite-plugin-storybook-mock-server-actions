import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";

describe("analyze", () => {
  it("returns an empty array when the source has no 'use server' string at all", () => {
    const code = `export function plain() { return 1; }`;
    expect(analyze(code, "virtual.ts")).toEqual([]);
  });

  it("returns an empty array for code that merely mentions the phrase outside a directive", () => {
    const code = `// this comment says use server but is not a directive\nexport function plain() { return 1; }`;
    expect(analyze(code, "virtual.ts")).toEqual([]);
  });

  describe("module-level directive", () => {
    const code = `
'use server';
export async function createTodo(formData) {
  return { ok: true };
}
export const deleteTodo = async (id) => {
  return { ok: true };
};
export default async function primary() {
  return 1;
}
function notExported() {
  return 0;
}
`;
    const targets = analyze(code, "actions/todo.ts");

    it("collects every exported function binding", () => {
      expect(targets.map((t) => [t.kind, t.name])).toEqual([
        ["declaration", "createTodo"],
        ["variableInit", "deleteTodo"],
        ["exportDefault", "default"],
      ]);
    });

    it("ids are namespaced by the module id", () => {
      expect(targets.map((t) => t.id)).toEqual([
        "actions/todo.ts#createTodo",
        "actions/todo.ts#deleteTodo",
        "actions/todo.ts#default",
      ]);
    });

    it("marks named function exports so codegen re-emits the export keyword", () => {
      const declaration = targets.find((t) => t.kind === "declaration");
      expect(declaration?.exported).toBe(true);
    });

    it("does not collect non-exported top-level functions", () => {
      expect(targets.some((t) => t.name === "notExported")).toBe(false);
    });
  });

  describe("inline function-level directive", () => {
    const code = `
export const api = {
  create: async (formData) => {
    'use server';
    return { ok: true };
  },
  formatLabel: (todo) => todo.title.toUpperCase(),
  async remove(id) {
    'use server';
    return { ok: true };
  },
};

class Store {
  save = async (data) => {
    'use server';
    return true;
  };
  static async purge() {
    'use server';
    return true;
  }
  plainMethod() {
    return 'noop';
  }
}
`;
    const targets = analyze(code, "actions/api.ts");

    it("detects an object property whose value has its own directive", () => {
      const target = targets.find((t) => t.name === "api.create");
      expect(target?.kind).toBe("objectPropertyValue");
    });

    it("detects an object method-shorthand with its own directive", () => {
      const target = targets.find((t) => t.name === "api.remove");
      expect(target?.kind).toBe("objectMethodShorthand");
    });

    it("does not touch object members without their own directive", () => {
      expect(targets.some((t) => t.name.includes("formatLabel"))).toBe(false);
    });

    it("detects a class field initialized with a directive-bearing arrow function", () => {
      const target = targets.find((t) => t.name === "Store.save");
      expect(target?.kind).toBe("variableInit");
    });

    it("detects a static class method with its own directive", () => {
      const target = targets.find((t) => t.name === "Store.purge");
      expect(target?.kind).toBe("classMethod");
      expect(target?.isStatic).toBe(true);
    });

    it("does not touch class methods without their own directive", () => {
      expect(targets.some((t) => t.name.includes("plainMethod"))).toBe(false);
    });
  });

  it("only replaces the function node's own range for objectPropertyValue targets", () => {
    const code = `export const api = { create: async () => { 'use server'; return 1; } };`;
    const [target] = analyze(code, "virtual.ts");
    expect(target).toBeDefined();
    expect(code.slice(target!.start, target!.end)).toBe("async () => { 'use server'; return 1; }");
  });

  it("replaces the whole property node for objectMethodShorthand targets", () => {
    const code = `export const api = { async create() { 'use server'; return 1; } };`;
    const [target] = analyze(code, "virtual.ts");
    expect(target).toBeDefined();
    expect(code.slice(target!.start, target!.end)).toBe("async create() { 'use server'; return 1; }");
  });
});

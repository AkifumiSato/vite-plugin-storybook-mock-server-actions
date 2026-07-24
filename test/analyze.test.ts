import { describe, expect, test } from "vitest";
import { analyze } from "../src/analyze";

describe("analyze", () => {
  test(`returns an empty array when the source has no "use server" string at all`, () => {
    // Arrange
    const code = `export function plain() { return 1; }`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toEqual([]);
  });

  test("returns an empty array for code that merely mentions the phrase outside a directive", () => {
    // Arrange
    const code = `// this comment says use server but is not a directive\nexport function plain() { return 1; }`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toEqual([]);
  });

  describe("module-level directive", () => {
    const moduleCode = `
"use server";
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

    test("collects every exported function binding", () => {
      // Arrange
      const code = moduleCode;
      // Act
      const targets = analyze(code, "actions/todo.ts");
      // Assert
      expect(targets.map((t) => [t.kind, t.name])).toEqual([
        ["declaration", "createTodo"],
        ["variableInit", "deleteTodo"],
        ["exportDefault", "default"],
      ]);
    });

    test("ids are namespaced by the module id", () => {
      // Arrange
      const code = moduleCode;
      // Act
      const targets = analyze(code, "actions/todo.ts");
      // Assert
      expect(targets.map((t) => t.id)).toEqual([
        "actions/todo.ts#createTodo",
        "actions/todo.ts#deleteTodo",
        "actions/todo.ts#default",
      ]);
    });

    test("marks named function exports so codegen re-emits the export keyword", () => {
      // Arrange
      const code = moduleCode;
      // Act
      const targets = analyze(code, "actions/todo.ts");
      // Assert
      const declaration = targets.find((t) => t.kind === "declaration");
      expect(declaration?.exported).toBe(true);
    });

    test("does not collect non-exported top-level functions", () => {
      // Arrange
      const code = moduleCode;
      // Act
      const targets = analyze(code, "actions/todo.ts");
      // Assert
      expect(targets.some((t) => t.name === "notExported")).toBe(false);
    });
  });

  describe("inline function-level directive", () => {
    const inlineCode = `
export const api = {
  create: async (formData) => {
    "use server";
    return { ok: true };
  },
  formatLabel: (todo) => todo.title.toUpperCase(),
  async remove(id) {
    "use server";
    return { ok: true };
  },
};

class Store {
  save = async (data) => {
    "use server";
    return true;
  };
  static async purge() {
    "use server";
    return true;
  }
  plainMethod() {
    return 'noop';
  }
}
`;

    test("detects an object property whose value has its own directive", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      const target = targets.find((t) => t.name === "api.create");
      expect(target?.kind).toBe("objectPropertyValue");
    });

    test("detects an object method-shorthand with its own directive", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      const target = targets.find((t) => t.name === "api.remove");
      expect(target?.kind).toBe("objectMethodShorthand");
    });

    test("does not touch object members without their own directive", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      expect(targets.some((t) => t.name.includes("formatLabel"))).toBe(false);
    });

    test("detects a class field initialized with a directive-bearing arrow function", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      const target = targets.find((t) => t.name === "Store.save");
      expect(target?.kind).toBe("variableInit");
    });

    test("detects a static class method with its own directive", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      const target = targets.find((t) => t.name === "Store.purge");
      expect(target?.kind).toBe("classMethod");
      expect(target?.isStatic).toBe(true);
    });

    test("does not touch class methods without their own directive", () => {
      // Arrange
      const code = inlineCode;
      // Act
      const targets = analyze(code, "actions/api.ts");
      // Assert
      expect(targets.some((t) => t.name.includes("plainMethod"))).toBe(false);
    });
  });

  test("only replaces the function node's own range for objectPropertyValue targets", () => {
    // Arrange
    const code = `export const api = { create: async () => { "use server"; return 1; } };`;
    // Act
    const [target] = analyze(code, "virtual.ts");
    // Assert
    expect(target).toBeDefined();
    expect(code.slice(target!.start, target!.end)).toBe(`async () => { "use server"; return 1; }`);
  });

  test("replaces the whole property node for objectMethodShorthand targets", () => {
    // Arrange
    const code = `export const api = { async create() { "use server"; return 1; } };`;
    // Act
    const [target] = analyze(code, "virtual.ts");
    // Assert
    expect(target).toBeDefined();
    expect(code.slice(target!.start, target!.end)).toBe(
      `async create() { "use server"; return 1; }`,
    );
  });

  test("returns an empty array when the source fails to parse", () => {
    // Arrange
    const code = `"use server";\nexport function broken( { return 1; }`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toEqual([]);
  });

  test("does not treat a directive as leading when it is not the function body's first statement", () => {
    // Arrange
    const code = `export const api = { create: async () => { doSomething(); "use server"; return 1; } };`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toEqual([]);
  });

  test("does not detect a directive-like string in an expression-bodied arrow function", () => {
    // Arrange
    const code = `export const create = () => "use server";`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toEqual([]);
  });

  test("detects an inline directive on a function nested inside another function's body, regardless of depth", () => {
    // Arrange
    const code = `
export function outer() {
  const inner = async () => {
    "use server";
    return 1;
  };
  return inner;
}
`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets.map((t) => [t.kind, t.name])).toEqual([["variableInit", "inner"]]);
  });

  test("dedupes a function that is both covered by a module-level directive and carries its own redundant inline directive", () => {
    // Arrange
    const code = `
"use server";
export async function createTodo() {
  "use server";
  return 1;
}
`;
    // Act
    const targets = analyze(code, "actions/todo.ts");
    // Assert
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ kind: "declaration", name: "createTodo", exported: true });
  });

  test("detects a function-level directive on a plain exported function declaration without a module-level directive", () => {
    // Arrange
    const code = `export async function createTodo(formData) {\n  "use server";\n  return 1;\n}\n\nfunction helper() {\n  return 2;\n}`;
    // Act
    const targets = analyze(code, "actions/todo.ts");
    // Assert
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ kind: "declaration", name: "createTodo", exported: true });
  });

  test("detects a function-level directive on a non-exported function declaration", () => {
    // Arrange
    const code = `async function createTodo(formData) {\n  "use server";\n  return 1;\n}`;
    // Act
    const targets = analyze(code, "actions/todo.ts");
    // Assert
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ kind: "declaration", name: "createTodo", exported: false });
  });

  test("detects a function-level directive on a default export even without a module-level directive", () => {
    // Arrange
    const code = `export default async function() {\n  "use server";\n  return 1;\n}`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toHaveLength(1);
    expect(targets[0]?.kind).toBe("exportDefault");
    // Only the function itself is replaced — the "export default " prefix is left untouched.
    expect(code.slice(targets[0]!.start, targets[0]!.end).startsWith("export default")).toBe(false);
  });

  test("marks a static class field (PropertyDefinition) as isStatic and only replaces its initializer", () => {
    // Arrange
    const code = `class Store {\n  static save = async () => {\n    "use server";\n    return 1;\n  };\n}`;
    // Act
    const targets = analyze(code, "virtual.ts");
    // Assert
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ kind: "variableInit", name: "Store.save", isStatic: true });
    // The replaced range is just the arrow function — "static save = " and the
    // trailing ";" stay in the original source, so codegen doesn't need to
    // re-emit the "static" keyword itself for this kind.
    expect(code.slice(targets[0]!.start, targets[0]!.end).startsWith("static")).toBe(false);
  });
});

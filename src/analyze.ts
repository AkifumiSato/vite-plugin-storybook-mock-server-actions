import { parseSync } from "oxc-parser";
import { walk } from "estree-walker";

export type FunctionTargetKind =
  | "declaration"
  | "exportDefault"
  | "variableInit"
  | "objectPropertyValue"
  | "objectMethodShorthand"
  | "classMethod";

export interface FunctionTarget {
  /** Stable id used for the mock registry (`${moduleId}#${name}`). */
  id: string;
  /** Byte offset (inclusive) in the original source where the replacement starts. */
  start: number;
  /** Byte offset (exclusive) in the original source where the replacement ends. */
  end: number;
  kind: FunctionTargetKind;
  /** Export/property/method name, used both for the id and for codegen. */
  name: string;
  /** Only meaningful for `kind: "declaration"` — whether to re-emit the `export` keyword. */
  exported: boolean;
  /** Only meaningful for `kind: "classMethod"` — whether to re-emit the `static` keyword. */
  isStatic: boolean;
}

// oxc-parser's AST carries extra TS-specific fields on top of ESTree, so we use
// loose node typing here rather than fight @types/estree's stricter shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

const USE_SERVER_DIRECTIVE = "use server";

/** Cheap pre-filter so we only invoke the parser for files that could possibly match. */
export function mayContainUseServerDirective(code: string): boolean {
  return code.includes(USE_SERVER_DIRECTIVE);
}

function hasLeadingDirective(body: AnyNode[] | undefined, directive: string): boolean {
  const first = body?.[0];
  return first?.type === "ExpressionStatement" && first.directive === directive;
}

function isFunctionLike(node: AnyNode): boolean {
  return (
    node?.type === "FunctionDeclaration" ||
    node?.type === "FunctionExpression" ||
    node?.type === "ArrowFunctionExpression"
  );
}

function hasOwnUseServerDirective(fn: AnyNode): boolean {
  return (
    fn.body?.type === "BlockStatement" && hasLeadingDirective(fn.body.body, USE_SERVER_DIRECTIVE)
  );
}

function keyText(code: string, key: AnyNode): string | undefined {
  if (key.computed) return undefined;
  return code.slice(key.start, key.end);
}

function keyName(key: AnyNode): string | undefined {
  if (key.type === "Identifier") return key.name;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return undefined;
}

interface AncestorFrame {
  node: AnyNode;
}

function findEnclosingBindingName(
  ancestors: AncestorFrame[],
  fromIndex: number,
): string | undefined {
  // Walk upward looking for `const NAME = <object/class expression>` to produce
  // readable ids like `api.create`. Best-effort only — falls back to undefined.
  for (let i = fromIndex; i >= 0; i--) {
    const node = ancestors[i]?.node;
    if (node?.type === "VariableDeclarator" && node.id?.type === "Identifier") {
      return node.id.name;
    }
    if (
      (node?.type === "ClassDeclaration" || node?.type === "ClassExpression") &&
      node.id?.type === "Identifier"
    ) {
      return node.id.name;
    }
    // Stop walking once we leave the immediate container chain (object/class body).
    if (
      node?.type !== "ObjectExpression" &&
      node?.type !== "Property" &&
      node?.type !== "ClassBody" &&
      node?.type !== "MethodDefinition"
    ) {
      break;
    }
  }
  return undefined;
}

/**
 * Parses `code` and returns every function-like node that should be replaced with
 * a Storybook `fn()` mock: either because the whole module is `'use server'`, or
 * because the function itself carries an inline `'use server'` directive (e.g. a
 * single method inside an otherwise plain exported object).
 */
export function analyze(code: string, moduleId: string): FunctionTarget[] {
  if (!mayContainUseServerDirective(code)) return [];

  let program: AnyNode;
  try {
    const result = parseSync(moduleId, code, { sourceType: "module" });
    if (result.errors.length > 0) return [];
    program = result.program;
  } catch {
    return [];
  }

  const moduleLevelDirective = hasLeadingDirective(program.body, USE_SERVER_DIRECTIVE);
  const targets: FunctionTarget[] = [];
  const seenFunctionStarts = new Set<number>();
  let anonymousCounter = 0;

  const nextAnonymousId = () => `anonymous_${anonymousCounter++}`;

  const pushTarget = (target: Omit<FunctionTarget, "id"> & { functionStart: number }) => {
    if (seenFunctionStarts.has(target.functionStart)) return;
    seenFunctionStarts.add(target.functionStart);
    targets.push({ id: `${moduleId}#${target.name}`, ...target });
  };

  // --- Pass 1: inline `'use server'` directives, anywhere in the module. ---
  const ancestors: AncestorFrame[] = [];
  walk(program, {
    enter(node: AnyNode, parent: AnyNode) {
      ancestors.push({ node });
      if (!isFunctionLike(node) || !hasOwnUseServerDirective(node)) return;

      const idx = ancestors.length - 1;

      if (parent?.type === "Property") {
        const key = keyName(parent.key);
        const enclosing = findEnclosingBindingName(ancestors, idx - 2);
        const name = key ? (enclosing ? `${enclosing}.${key}` : key) : nextAnonymousId();
        const kt = keyText(code, parent.key);
        if (parent.method) {
          if (kt === undefined) return; // computed keys unsupported, leave untouched
          pushTarget({
            functionStart: node.start,
            start: parent.start,
            end: parent.end,
            kind: "objectMethodShorthand",
            name,
            exported: false,
            isStatic: false,
          });
        } else {
          pushTarget({
            functionStart: node.start,
            start: node.start,
            end: node.end,
            kind: "objectPropertyValue",
            name,
            exported: false,
            isStatic: false,
          });
        }
        return;
      }

      if (parent?.type === "MethodDefinition") {
        const key = keyName(parent.key);
        const enclosing = findEnclosingBindingName(ancestors, idx - 2);
        const name = key ? (enclosing ? `${enclosing}.${key}` : key) : nextAnonymousId();
        pushTarget({
          functionStart: node.start,
          start: parent.start,
          end: parent.end,
          kind: "classMethod",
          name,
          exported: false,
          isStatic: Boolean(parent.static),
        });
        return;
      }

      if (parent?.type === "VariableDeclarator" && parent.id?.type === "Identifier") {
        pushTarget({
          functionStart: node.start,
          start: node.start,
          end: node.end,
          kind: "variableInit",
          name: parent.id.name,
          exported: false,
          isStatic: false,
        });
        return;
      }

      // Class field assigned an arrow/function expression (`save = async () => {...}`)
      // replaces the same way as `variableInit` — only the right-hand side changes.
      if (parent?.type === "PropertyDefinition" && !parent.computed) {
        const key = keyName(parent.key);
        const enclosing = findEnclosingBindingName(ancestors, idx - 2);
        const name = key ? (enclosing ? `${enclosing}.${key}` : key) : nextAnonymousId();
        pushTarget({
          functionStart: node.start,
          start: node.start,
          end: node.end,
          kind: "variableInit",
          name,
          exported: false,
          isStatic: Boolean(parent.static),
        });
        return;
      }

      if (parent?.type === "ExportDefaultDeclaration") {
        pushTarget({
          functionStart: node.start,
          start: node.start,
          end: node.end,
          kind: "exportDefault",
          name: "default",
          exported: false,
          isStatic: false,
        });
        return;
      }

      if (node.type === "FunctionDeclaration") {
        const exported = parent?.type === "ExportNamedDeclaration";
        const outer = exported ? parent : node;
        pushTarget({
          functionStart: node.start,
          start: outer.start,
          end: outer.end,
          kind: "declaration",
          name: node.id?.name ?? nextAnonymousId(),
          exported,
          isStatic: false,
        });
      }
    },
    leave() {
      ancestors.pop();
    },
  });

  // --- Pass 2: whole-module `'use server'` — every top-level export is an action. ---
  if (moduleLevelDirective) {
    for (const stmt of program.body) {
      if (stmt.type === "ExportDefaultDeclaration" && isFunctionLike(stmt.declaration)) {
        pushTarget({
          functionStart: stmt.declaration.start,
          start: stmt.declaration.start,
          end: stmt.declaration.end,
          kind: "exportDefault",
          name: "default",
          exported: false,
          isStatic: false,
        });
        continue;
      }

      if (stmt.type !== "ExportNamedDeclaration" || !stmt.declaration) continue;
      const decl = stmt.declaration;

      if (decl.type === "FunctionDeclaration") {
        pushTarget({
          functionStart: decl.start,
          start: stmt.start,
          end: stmt.end,
          kind: "declaration",
          name: decl.id?.name ?? nextAnonymousId(),
          exported: true,
          isStatic: false,
        });
        continue;
      }

      if (decl.type === "VariableDeclaration") {
        for (const declarator of decl.declarations) {
          if (declarator.id?.type !== "Identifier" || !isFunctionLike(declarator.init)) continue;
          pushTarget({
            functionStart: declarator.init.start,
            start: declarator.init.start,
            end: declarator.init.end,
            kind: "variableInit",
            name: declarator.id.name,
            exported: false,
            isStatic: false,
          });
        }
      }
    }
  }

  return targets.sort((a, b) => a.start - b.start);
}

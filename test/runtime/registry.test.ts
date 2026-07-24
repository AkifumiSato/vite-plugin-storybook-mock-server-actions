import { fn } from "storybook/test";
import { describe, expect, test, vi } from "vitest";

async function freshRegistry() {
  vi.resetModules();
  return await import("../../src/runtime/registry");
}

describe("runtime/registry", () => {
  test("resetServerFunctionMocks reverts an overridden mock back to the implementation passed to fn(), not to undefined", async () => {
    // Arrange
    const { registerServerFunctionMock, resetServerFunctionMocks } = await freshRegistry();
    const mock = fn(async () => "original");
    registerServerFunctionMock("mod.ts#action", mock);
    mock.mockImplementation(async () => "overridden");
    await expect(mock()).resolves.toBe("overridden");
    // Act
    resetServerFunctionMocks();
    // Assert
    await expect(mock()).resolves.toBe("original");
  });

  test("resetServerFunctionMocks clears call history", async () => {
    // Arrange
    const { registerServerFunctionMock, resetServerFunctionMocks } = await freshRegistry();
    const mock = fn(async () => undefined);
    registerServerFunctionMock("mod.ts#action", mock);
    await mock();
    expect(mock).toHaveBeenCalledTimes(1);
    // Act
    resetServerFunctionMocks();
    // Assert
    expect(mock).toHaveBeenCalledTimes(0);
  });

  test("resetServerFunctionMocks is a no-op when nothing is registered", async () => {
    // Arrange
    const { resetServerFunctionMocks } = await freshRegistry();
    // Act & Assert
    expect(() => resetServerFunctionMocks()).not.toThrow();
  });

  describe("applyServerFunctionOverrides", () => {
    test("applies overrides passed as a Map keyed by the mock function itself", async () => {
      // Arrange
      const { applyServerFunctionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      // Act
      applyServerFunctionOverrides(new Map([[mock, async () => "overridden"]]));
      // Assert
      await expect(mock()).resolves.toBe("overridden");
    });

    test("applies overrides passed as a Record keyed by the registered id", async () => {
      // Arrange
      const { registerServerFunctionMock, applyServerFunctionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      registerServerFunctionMock("mod.ts#action", mock);
      // Act
      applyServerFunctionOverrides({ "mod.ts#action": async () => "overridden" });
      // Assert
      await expect(mock()).resolves.toBe("overridden");
    });

    test("silently ignores a Record override whose id was never registered", async () => {
      // Arrange
      const { applyServerFunctionOverrides } = await freshRegistry();
      // Act & Assert
      expect(() => applyServerFunctionOverrides({ "unknown#id": async () => "x" })).not.toThrow();
    });

    test("is a no-op when called with undefined", async () => {
      // Arrange
      const { registerServerFunctionMock, applyServerFunctionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      registerServerFunctionMock("mod.ts#action", mock);
      // Act
      applyServerFunctionOverrides(undefined);
      // Assert
      await expect(mock()).resolves.toBe("default");
    });
  });
});

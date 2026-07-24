import { fn } from "storybook/test";
import { describe, expect, test, vi } from "vitest";

async function freshRegistry() {
  vi.resetModules();
  return await import("../../src/runtime/registry");
}

describe("runtime/registry", () => {
  test("resetServerActionMocks reverts an overridden mock back to the implementation passed to fn(), not to undefined", async () => {
    // Arrange
    const { registerServerActionMock, resetServerActionMocks } = await freshRegistry();
    const mock = fn(async () => "original");
    registerServerActionMock("mod.ts#action", mock);
    mock.mockImplementation(async () => "overridden");
    await expect(mock()).resolves.toBe("overridden");
    // Act
    resetServerActionMocks();
    // Assert
    await expect(mock()).resolves.toBe("original");
  });

  test("resetServerActionMocks clears call history", async () => {
    // Arrange
    const { registerServerActionMock, resetServerActionMocks } = await freshRegistry();
    const mock = fn(async () => undefined);
    registerServerActionMock("mod.ts#action", mock);
    await mock();
    expect(mock).toHaveBeenCalledTimes(1);
    // Act
    resetServerActionMocks();
    // Assert
    expect(mock).toHaveBeenCalledTimes(0);
  });

  test("resetServerActionMocks is a no-op when nothing is registered", async () => {
    // Arrange
    const { resetServerActionMocks } = await freshRegistry();
    // Act & Assert
    expect(() => resetServerActionMocks()).not.toThrow();
  });

  describe("applyServerActionOverrides", () => {
    test("applies overrides passed as a Map keyed by the mock function itself", async () => {
      // Arrange
      const { applyServerActionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      // Act
      applyServerActionOverrides(new Map([[mock, async () => "overridden"]]));
      // Assert
      await expect(mock()).resolves.toBe("overridden");
    });

    test("applies overrides passed as a Record keyed by the registered id", async () => {
      // Arrange
      const { registerServerActionMock, applyServerActionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      registerServerActionMock("mod.ts#action", mock);
      // Act
      applyServerActionOverrides({ "mod.ts#action": async () => "overridden" });
      // Assert
      await expect(mock()).resolves.toBe("overridden");
    });

    test("silently ignores a Record override whose id was never registered", async () => {
      // Arrange
      const { applyServerActionOverrides } = await freshRegistry();
      // Act & Assert
      expect(() => applyServerActionOverrides({ "unknown#id": async () => "x" })).not.toThrow();
    });

    test("is a no-op when called with undefined", async () => {
      // Arrange
      const { registerServerActionMock, applyServerActionOverrides } = await freshRegistry();
      const mock = fn(async () => "default");
      registerServerActionMock("mod.ts#action", mock);
      // Act
      applyServerActionOverrides(undefined);
      // Assert
      await expect(mock()).resolves.toBe("default");
    });
  });
});

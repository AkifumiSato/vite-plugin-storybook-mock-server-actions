import { fn } from "storybook/test";
import { describe, expect, test, vi } from "vitest";
import { withServerFunctionMocks } from "../../src/runtime/decorator";
import { registerServerFunctionMock } from "../../src/runtime/registry";

function context(parameters: Record<string, unknown> = {}) {
  return { parameters } as never;
}

describe("withServerFunctionMocks", () => {
  test("resets a mock that was overridden by a previous story before rendering", async () => {
    // Arrange
    const mock = fn(async () => "default");
    registerServerFunctionMock("mod.ts#reset-test", mock);
    mock.mockImplementation(async () => "leftover-from-previous-story");
    const story = vi.fn(() => "rendered");
    // Act
    withServerFunctionMocks(story as never, context());
    // Assert
    await expect(mock()).resolves.toBe("default");
  });

  test("applies parameters.serverFunctions Map overrides before rendering the story", async () => {
    // Arrange
    const mock = fn(async () => "default");
    registerServerFunctionMock("mod.ts#override-test", mock);
    const story = vi.fn(() => "rendered");
    // Act
    withServerFunctionMocks(
      story as never,
      context({ serverFunctions: new Map([[mock, async () => "overridden"]]) }),
    );
    // Assert
    await expect(mock()).resolves.toBe("overridden");
  });

  test("returns the story's render result", () => {
    // Arrange
    const story = vi.fn(() => "rendered-output");
    // Act
    const result = withServerFunctionMocks(story as never, context());
    // Assert
    expect(result).toBe("rendered-output");
  });

  test("does not throw when parameters.serverFunctions is not set", () => {
    // Arrange
    const story = vi.fn(() => "rendered");
    // Act & Assert
    expect(() => withServerFunctionMocks(story as never, context())).not.toThrow();
  });

  test("calls the story exactly once", () => {
    // Arrange
    const story = vi.fn(() => "rendered");
    // Act
    withServerFunctionMocks(story as never, context());
    // Assert
    expect(story).toHaveBeenCalledTimes(1);
  });
});

import { fn } from "storybook/test";
import { describe, expect, test, vi } from "vitest";
import { withServerActionMocks } from "../../src/runtime/decorator";
import { registerServerActionMock } from "../../src/runtime/registry";

function context(parameters: Record<string, unknown> = {}) {
  return { parameters } as never;
}

describe("withServerActionMocks", () => {
  test("resets a mock that was overridden by a previous story before rendering", async () => {
    // Arrange
    const mock = fn(async () => "default");
    registerServerActionMock("mod.ts#reset-test", mock);
    mock.mockImplementation(async () => "leftover-from-previous-story");
    const story = vi.fn(() => "rendered");
    // Act
    withServerActionMocks(story as never, context());
    // Assert
    await expect(mock()).resolves.toBe("default");
  });

  test("applies parameters.serverActions Map overrides before rendering the story", async () => {
    // Arrange
    const mock = fn(async () => "default");
    registerServerActionMock("mod.ts#override-test", mock);
    const story = vi.fn(() => "rendered");
    // Act
    withServerActionMocks(
      story as never,
      context({ serverActions: new Map([[mock, async () => "overridden"]]) }),
    );
    // Assert
    await expect(mock()).resolves.toBe("overridden");
  });

  test("returns the story's render result", () => {
    // Arrange
    const story = vi.fn(() => "rendered-output");
    // Act
    const result = withServerActionMocks(story as never, context());
    // Assert
    expect(result).toBe("rendered-output");
  });

  test("does not throw when parameters.serverActions is not set", () => {
    // Arrange
    const story = vi.fn(() => "rendered");
    // Act & Assert
    expect(() => withServerActionMocks(story as never, context())).not.toThrow();
  });

  test("calls the story exactly once", () => {
    // Arrange
    const story = vi.fn(() => "rendered");
    // Act
    withServerActionMocks(story as never, context());
    // Assert
    expect(story).toHaveBeenCalledTimes(1);
  });
});

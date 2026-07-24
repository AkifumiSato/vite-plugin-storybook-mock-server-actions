import type { Mock } from "storybook/test";

type Procedure = (...args: never[]) => unknown;
export type ServerActionMock = Mock<Procedure>;
export type ServerActionImplementation = (...args: never[]) => unknown;
export type ServerActionOverrides =
  | Map<ServerActionMock, ServerActionImplementation>
  | Record<string, ServerActionImplementation>;

const registry = new Map<string, ServerActionMock>();

export function registerServerActionMock(id: string, mock: ServerActionMock): void {
  registry.set(id, mock);
}

export function resetServerActionMocks(): void {
  for (const mock of registry.values()) {
    mock.mockReset();
  }
}

export function applyServerActionOverrides(overrides?: ServerActionOverrides): void {
  if (!overrides) return;

  if (overrides instanceof Map) {
    for (const [mock, implementation] of overrides) {
      mock.mockImplementation(implementation);
    }
    return;
  }

  for (const [id, implementation] of Object.entries(overrides)) {
    const mock = registry.get(id);
    if (mock) mock.mockImplementation(implementation);
  }
}

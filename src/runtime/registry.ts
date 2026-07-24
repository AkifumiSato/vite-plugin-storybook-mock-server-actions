import type { Mock } from "storybook/test";

type Procedure = (...args: never[]) => unknown;
export type ServerFunctionMock = Mock<Procedure>;
export type ServerFunctionImplementation = (...args: never[]) => unknown;
export type ServerFunctionOverrides =
  | Map<ServerFunctionMock, ServerFunctionImplementation>
  | Record<string, ServerFunctionImplementation>;

const registry = new Map<string, ServerFunctionMock>();

export function registerServerFunctionMock(id: string, mock: ServerFunctionMock): void {
  registry.set(id, mock);
}

export function resetServerFunctionMocks(): void {
  for (const mock of registry.values()) {
    mock.mockReset();
  }
}

export function applyServerFunctionOverrides(overrides?: ServerFunctionOverrides): void {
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

// Browser-only persistence for synthetic test data. Never used by HTTP transport.
export const MOCK_STORAGE_KEY = "diplomnavigator:mock:v1";
export const MOCK_SUPERVISOR_TOPICS_KEY = `${MOCK_STORAGE_KEY}:supervisor-topics`;

export function readMockState<T>(key: string, fallback: T, valid: (value: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const value: unknown = JSON.parse(raw);
      if (valid(value)) return value as T;
    }
  } catch {
    // Storage can be unavailable or contain an obsolete snapshot.
  }
  return fallback;
}

export function writeMockState<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn("Mock data could not be persisted", error);
  }
}

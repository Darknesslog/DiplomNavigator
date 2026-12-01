export const useMocks =
  import.meta.env.VITE_USE_MOCKS === "true";

export const sessionKey = useMocks ? "mock_access_token" : "access_token";

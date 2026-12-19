import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("Production store session restoration failure handling", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    // Exercise the actual production data loader, not its test-only early return.
    vi.doMock("./runtime", () => ({ IS_TEST_ENV: false }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock("./runtime");
    localStorage.clear();
  });

  it("keeps the persisted session blocked with a retryable error and no unhandled rejection", async () => {
    const { api, ApiError } = await import("@/services/api");
    const { useStore } = await import("./index");
    const { owner } = await import("@/test/clinicFixtures");
    const refresh = vi.spyOn(api, "refreshAccessToken").mockRejectedValue(new ApiError("Server vaqtincha javob bermayapti. Qayta urinib ko‘ring.", 502));
    const me = vi.spyOn(api.auth, "getMe");
    useStore.setState({ currentUser: owner, isAuthenticated: true, isRestoringSession: false });

    await expect(useStore.getState().fetchInitialData()).resolves.toBeUndefined();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(me).not.toHaveBeenCalled();
    expect(useStore.getState()).toMatchObject({
      isAuthenticated: true, currentUser: owner, isRestoringSession: true,
      isLoadingData: false, isInitialized: false,
      dataError: "Server vaqtincha javob bermayapti. Qayta urinib ko‘ring.",
    });

    await useStore.getState().fetchInitialData();
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(useStore.getState().isLoadingData).toBe(false);
  }, 15000);

  it("does not publish an old refresh failure after logout", async () => {
    const { api, ApiError } = await import("@/services/api");
    const { useStore } = await import("./index");
    const { owner } = await import("@/test/clinicFixtures");
    let reject!: (error: unknown) => void;
    vi.spyOn(api, "refreshAccessToken").mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
    useStore.setState({ currentUser: owner, isAuthenticated: true, isRestoringSession: false });
    const pending = useStore.getState().fetchInitialData();
    useStore.getState().expireSession();
    reject(new ApiError("Old refresh failure", 502));
    await pending;
    expect(useStore.getState()).toMatchObject({
      currentUser: null, isAuthenticated: false, isRestoringSession: false,
      isLoadingData: false, dataError: null,
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, formatApiErrorMessage } from "./api";
import { normalizeChild } from "./api/children";
import { normalizeParent } from "./api/parents";
import { normalizeAssessment, normalizeProgress } from "./api/clinical";
import { normalizeActivityLog, normalizeNotification } from "./api/platform";
import { getAllPages, getPaginatedPage } from "./api/pagination";
import type { ApiClient } from "./api/client";
import { useStore } from "@/store";

const TEST_VALID_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1MSIsImV4cCI6NDEwMjQ0NDgwMH0.sig";

describe("P8 Frontend Adapter Suite (B.11)", () => {
  beforeEach(() => {
    api.setToken(TEST_VALID_JWT);
    api.setRefreshToken(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    api.setToken(null);
    api.setRefreshToken(null);
  });

  it("normalizeChild keeps Child.id and parentId distinct from ChildParent.id", () => {
    const child = normalizeChild({
      id: "child-uuid-1",
      firstName: "Ali",
      lastName: "Valiyev",
      birthDate: "2020-05-10",
      gender: "MALE",
      status: "ACTIVE",
      parents: [
        {
          id: "child-parent-join-secondary",
          parentId: "parent-profile-secondary",
          isPrimary: false,
        },
        {
          id: "child-parent-join-primary",
          parentId: "parent-profile-primary",
          isPrimary: true,
          parent: {
            id: "parent-profile-primary",
            user: { fullName: "Malika", phone: "+998901234567" },
          },
        },
      ],
    });

    expect(child.id).toBe("child-uuid-1");
    expect(child.childId).toBe("child-uuid-1");
    expect(child.parentId).toBe("parent-profile-primary");
    expect(child.primaryParentId).toBe("parent-profile-primary");
    expect(child.childParentId).toBe("child-parent-join-primary");
    expect(child.parentId).not.toBe("child-parent-join-primary");
    expect(child.parentId).not.toBe("child-parent-join-secondary");
  });

  it("normalizeParent preserves parentId separately from authUserId", () => {
    const parent = normalizeParent({
      id: "parent-profile-1",
      authUserId: "auth-user-1",
      user: {
        id: "auth-user-1",
        fullName: "Malika Aliyeva",
        phone: "+998901234567",
        status: "ACTIVE",
      },
      address: "Tashkent",
      children: [{ id: "cp-row-1", childId: "child-1", isPrimary: true }],
    });

    expect(parent.id).toBe("parent-profile-1");
    expect(parent.parentId).toBe("parent-profile-1");
    expect(parent.authUserId).toBe("auth-user-1");
    expect(parent.childrenIds).toEqual(["child-1"]);
  });

  it("pagination enforces limit <= 100 and parses { items, meta } across multiple pages", async () => {
    const get = vi.fn().mockImplementation(async (_path: string, params: { page: number; limit: number }) => ({
      items:
        params.page === 1
          ? Array.from({ length: 100 }, (_, i) => ({ id: `row-${i}` }))
          : [{ id: "row-100" }],
      meta: { page: params.page, limit: params.limit, total: 101, totalPages: 2 },
    }));

    const pageOne = await getPaginatedPage(
      { get } as unknown as ApiClient,
      "/debtors",
      { page: 1, limit: 500 },
      (raw: { id: string }) => raw,
    );
    expect(pageOne.meta.limit).toBe(100);
    expect(get).toHaveBeenCalledWith("/debtors", { page: 1, limit: 100 });

    const all = await getAllPages(
      { get } as unknown as ApiClient,
      "/parent/my-children",
      { limit: 250 },
      (raw: { id: string }) => raw,
    );
    expect(all).toHaveLength(101);
  });

  it("parses paginated { items, meta } in ChildrenApi and PortalApi", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      items: [
        {
          id: "asmnt-1",
          childId: "child-1",
          specialistId: "spec-1",
          movementScore: null,
          coordinationScore: 4,
          flexibilityScore: null,
          activityToleranceScore: null,
          sessionResponseScore: null,
          professionalObservation: "Kuzatuv",
          assessedAt: "2026-11-25T10:00:00.000Z",
          child: { id: "child-1", firstName: "Ali", lastName: "Valiyev" },
          specialist: { id: "spec-1", user: { fullName: "Dr. Karim" } },
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });

    const assessments = await api.children.getAssessments("child-1");
    expect(assessments).toHaveLength(1);
    expect(assessments[0].scores.movement).toBeNull();
    expect(assessments[0].scores.coordination).toBe(4);
  });

  it("normalizes notifications with lowercase type, relatedEntity, unreadCount, and calls PATCH /unread", async () => {
    const legacy = normalizeNotification({
      id: "notif-1",
      recipientUserId: "auth-1",
      type: "ANNOUNCEMENT",
      title: "Eslatma",
      message: "Tizim yangilandi",
      readAt: null,
      relatedEntity: { type: "PROGRESS", id: "prog-1" },
      createdAt: "2026-11-25T10:00:00.000Z",
    });

    expect(legacy.type).toBe("system");
    expect(legacy.isRead).toBe(false);
    expect(legacy.userId).toBe("auth-1");
    expect(legacy.relatedEntity).toEqual({ type: "progress", id: "prog-1" });

    const progressNotif = normalizeNotification({
      id: "notif-2",
      userId: "auth-1",
      type: "SECURITY",
      title: "Parol",
      message: "O'zgartirildi",
      readAt: "2026-11-25T11:00:00.000Z",
    });
    expect(progressNotif.type).toBe("security");
    expect(progressNotif.isRead).toBe(true);

    vi.spyOn(api, "get").mockResolvedValue({
      items: [legacy],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      unreadCount: 7,
    });
    const page = await api.platform.getNotificationsPage({ page: 1, limit: 20 });
    expect(page.unreadCount).toBe(7);

    const patchSpy = vi.spyOn(api, "patch").mockResolvedValue(undefined);
    await api.platform.markNotificationUnread("notif-1");
    expect(patchSpy).toHaveBeenCalledWith("/notifications/notif-1/unread");
  });

  it("preserves nullable assessment scores and nullable recordedBy/activity actor fields without fake defaults", () => {
    const assessment = normalizeAssessment({
      id: "a1",
      childId: "c1",
      specialistId: "s1",
      movement: "Erkin harakat",
      coordination: null,
      flexibility: null,
      activityTolerance: null,
      sessionResponse: null,
      movementScore: null,
      coordinationScore: null,
      flexibilityScore: null,
      activityToleranceScore: null,
      sessionResponseScore: null,
      professionalObservation: "Birlamchi ko'rik",
      assessedAt: "2026-11-25",
    });

    expect(assessment.scores).toEqual({
      movement: null,
      coordination: null,
      flexibility: null,
      activityTolerance: null,
      sessionResponse: null,
    });
    expect(assessment.legacyText?.movement).toBe("Erkin harakat");

    const progress = normalizeProgress({
      id: "p1",
      childId: "c1",
      specialistId: "s1",
      recordedBy: "Dr. Ali",
      authorUserId: "auth-2",
      author: { id: "auth-2", fullName: "Dr. Ali", role: "SUPER_ADMIN" },
      description: "Yaxshilanish",
      occurredAt: "2026-11-25",
    });
    expect(progress.recordedBy).toBe("Dr. Ali");
    expect(progress.author).toEqual({ id: "auth-2", fullName: "Dr. Ali", role: "SUPER_ADMIN" });

    const sysLog = normalizeActivityLog({
      id: "log-1",
      actorId: null,
      actorName: null,
      actorRole: null,
      action: "CLEANUP",
      entity: "UserSession",
      entityId: null,
      description: "Expired sessions cleaned",
      timestamp: "2026-11-25T10:00:00.000Z",
    });
    expect(sysLog.actorId).toBeNull();
    expect(sysLog.actorName).toBeNull();
    expect(sysLog.actorRole).toBeNull();
  });

  it("preserves backend error code and requestId and distinguishes 503 auto-retry from 409 no-retry", async () => {
    const serializationPayload = {
      statusCode: 503,
      code: "SERIALIZATION_RETRY_EXHAUSTED",
      message: "Parallel tranzaksiya band",
      requestId: "req-503-abc",
      retryable: true,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers({ "x-request-id": "req-503-abc" }),
        json: async () => serializationPayload,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers({ "x-request-id": "req-503-abc" }),
        json: async () => serializationPayload,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers({ "x-request-id": "req-503-abc" }),
        json: async () => serializationPayload,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "x-request-id": "req-200-ok" }),
        json: async () => ({ saved: true }),
      });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await api.post<{ saved: boolean }>("/payments/top-up", {
      parentId: "p1",
      amount: 50000,
      method: "CASH",
      idempotencyKey: "fixed-idem-key-123",
    });

    expect(result).toEqual({ saved: true });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const call of fetchMock.mock.calls) {
      const init = call[1] as RequestInit;
      expect(init.body).toBe(
        JSON.stringify({
          parentId: "p1",
          amount: 50000,
          method: "CASH",
          idempotencyKey: "fixed-idem-key-123",
        }),
      );
    }

    // 409 VERSION_CONFLICT must NEVER retry
    const conflictFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      headers: new Headers({ "x-request-id": "req-409-xyz" }),
      json: async () => ({
        statusCode: 409,
        code: "VERSION_CONFLICT",
        message: "Qabul versiyasi eskirgan",
        requestId: "req-409-xyz",
      }),
    });
    globalThis.fetch = conflictFetch as unknown as typeof fetch;

    let caughtError: unknown;
    try {
      await api.post("/appointments/apt-1/attendance", {
        status: "PRESENT",
        expectedVersion: 0,
        idempotencyKey: "idem-key-409",
      });
    } catch (err) {
      caughtError = err;
    }

    expect(conflictFetch).toHaveBeenCalledTimes(1);
    expect(caughtError).toBeInstanceOf(ApiError);
    expect(caughtError).toMatchObject({
      status: 409,
      code: "VERSION_CONFLICT",
      requestId: "req-409-xyz",
      retryable: false,
    });
    expect(formatApiErrorMessage(caughtError)).not.toContain("VERSION_CONFLICT");
    expect(formatApiErrorMessage(caughtError)).not.toContain("req-409-xyz");
  });

  it("shows owner specialist setup guidance without technical codes or request IDs", () => {
    const caughtError = new ApiError(
      "Owner account is not linked to an active Specialist profile",
      409,
      undefined,
      { code: "OWNER_SPECIALIST_LINK_REQUIRED", requestId: "req-owner-123" },
    );

    expect(formatApiErrorMessage(caughtError)).toBe(
      "Markaz egasi faol mutaxassis profiliga bog'lanmagan. Avval mutaxassis profilini bog'lang, so'ng xizmatni biriktiring.",
    );
    expect(formatApiErrorMessage(caughtError)).not.toContain("OWNER_SPECIALIST_LINK_REQUIRED");
    expect(formatApiErrorMessage(caughtError)).not.toContain("req-owner-123");
  });

  it("preserves the endpoint-specific message for generic unauthorized responses", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers(),
      json: async () => ({
        statusCode: 401,
        code: "UNAUTHORIZED",
        message: "Invalid phone or password",
      }),
    }) as unknown as typeof fetch;

    let caughtError: unknown;
    try {
      await api.auth.login({
        phone: "+998900000000",
        password: "test-only-password",
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Telefon raqami yoki parol noto'g'ri.",
    });
    expect(formatApiErrorMessage(caughtError)).toBe(
      "Telefon raqami yoki parol noto'g'ri.",
    );
    expect(
      formatApiErrorMessage(
        new ApiError("Sessiya tugagan. Qayta tizimga kiring.", 401, undefined, {
          code: "UNAUTHORIZED",
        }),
      ),
    ).toBe("Sessiya tugagan. Qayta tizimga kiring.");
  });

  it.each([
    ["VERSION_CONFLICT", "Ma'lumot boshqa foydalanuvchi tomonidan o'zgartirilgan"],
    ["SCHEDULE_CONFLICT", "Tanlangan vaqt band"],
    ["BILLING_PARENT_MISSING", "to'lov hisob egasi"],
    ["ASSIGNMENT_NOT_ACTIVE", "Xizmat biriktirmasi faol emas"],
    ["INVALID_AMOUNT", "To'lov summasi noto'g'ri"],
    ["FORBIDDEN", "ruxsat yo'q"],
  ])("translates domain code %s into actionable Uzbek copy", (code, fragment) => {
    const error = new ApiError("Raw technical backend message", 409, undefined, {
      code,
      requestId: "req-technical-id",
    });
    const formatted = formatApiErrorMessage(error);
    expect(formatted).toContain(fragment);
    expect(formatted).not.toContain(code);
    expect(formatted).not.toContain("req-technical-id");
  });

  it("keeps accessToken in memory only, uses cookie-only refresh, and translates all 6 critical financial codes", async () => {
    window.localStorage.setItem("access_token", "legacy-leak");
    window.localStorage.setItem("refresh_token", "legacy-refresh-leak");
    api.setToken(null);
    expect(window.localStorage.getItem("access_token")).toBeNull();
    expect(window.localStorage.getItem("refresh_token")).toBeNull();

    const loginFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        accessToken: "mem-only-access",
        refreshToken: "should-never-touch-js-storage",
        user: {
          id: "u1",
          authUserId: "u1",
          phone: "+998901112233",
          fullName: "Owner",
          role: "SUPER_ADMIN",
          status: "ACTIVE",
        },
      }),
    });
    globalThis.fetch = loginFetch as unknown as typeof fetch;
    await api.auth.login({ phone: "+998901112233", password: "Password123!" });
    expect(api.getToken()).toBe("mem-only-access");
    expect(window.localStorage.getItem("access_token")).toBeNull();
    expect(window.localStorage.getItem("refresh_token")).toBeNull();
    expect(api.getRefreshToken()).toBeNull();

    const refreshFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({ accessToken: "rotated-mem-access" }),
    });
    globalThis.fetch = refreshFetch as unknown as typeof fetch;
    const restored = await api.refreshAccessToken();
    expect(restored).toBe("rotated-mem-access");
    expect(refreshFetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/refresh"),
      expect.objectContaining({
        credentials: "include",
        body: JSON.stringify({}),
      }),
    );

    const logoutFetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), json: async () => ({}) });
    globalThis.fetch = logoutFetch as unknown as typeof fetch;
    api.setToken(null);
    await api.auth.logout();
    expect(logoutFetch).toHaveBeenCalledTimes(1);
    expect(logoutFetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/logout"),
      expect.objectContaining({ credentials: "include", body: JSON.stringify({}) }),
    );

    api.setToken(TEST_VALID_JWT);
    const codes = [
      ["VERSION_CONFLICT", /yangilangan/i],
      ["LEGACY_CHARGE_EXISTS", /xizmat haqi yozuvi/i],
      ["BILLING_STATE_MISSING", /hisob-kitob holati topilmadi/i],
      ["BILLING_STATE_INCONSISTENT", /nomuvofiqlik/i],
      ["ASSIGNMENT_CAPACITY_EXCEEDED", /band qilingan/i],
      ["IDEMPOTENCY_KEY_CONFLICT", /amal kaliti/i],
    ] as const;

    for (const [code, expectedUzPattern] of codes) {
      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 409,
        headers: new Headers({ "x-request-id": `req-${code}` }),
        json: async () => ({ code, message: `English raw message for ${code}` }),
      }) as unknown as typeof fetch;
      await expect(api.post("/appointments/apt-1/attendance", {})).rejects.toMatchObject({
        code,
        message: expect.stringMatching(expectedUzPattern),
      });
    }
  });

  it("keeps authUserId separate from parentId on login in store", async () => {
    vi.spyOn(api.auth, "login").mockResolvedValue({
      accessToken: "jwt-access",
      user: {
        id: "auth-parent-user-id",
        authUserId: "auth-parent-user-id",
        parentId: "parent-profile-uuid",
        specialistId: null,
        specialistLinkCode: null,
        fullName: "Malika",
        phone: "+998901234567",
        role: "PARENT",
        status: "ACTIVE",
      },
    });

    const res = await useStore.getState().login("901234567", "Password123!");
    expect(res.success).toBe(true);
    expect(useStore.getState().currentUser).toMatchObject({
      id: "auth-parent-user-id",
      authUserId: "auth-parent-user-id",
      parentId: "parent-profile-uuid",
    });
  });

  it("retries safe GET on gateway errors without replaying POST mutations or refresh rotation", async () => {
    api.setToken(TEST_VALID_JWT);

    // Safe GET retries on 502/504 cold-start responses and succeeds
    const getFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 502, statusText: "", headers: new Headers(), json: async () => { throw new Error("not json"); } })
      .mockResolvedValueOnce({ ok: false, status: 504, statusText: "Gateway Timeout", headers: new Headers(), json: async () => { throw new Error("not json"); } })
      .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), json: async () => ({ status: "ok" }) });
    globalThis.fetch = getFetch as unknown as typeof fetch;
    await expect(api.get<{ status: string }>("/health")).resolves.toEqual({ status: "ok" });
    expect(getFetch).toHaveBeenCalledTimes(3);

    // Financial POST mutation MUST NOT retry on 502/504/timeout
    const postFetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: "",
      headers: new Headers(),
      json: async () => {
        throw new Error("not json");
      },
    });
    globalThis.fetch = postFetch as unknown as typeof fetch;
    await expect(
      api.post("/payments/top-up", {
        parentId: "p1",
        amount: 50000,
        method: "CASH",
        idempotencyKey: "no-retry-on-502",
      }),
    ).rejects.toMatchObject({ status: 502 });
    expect(postFetch).toHaveBeenCalledTimes(1);

    // A lost refresh response may already have rotated its cookie: never replay
    // automatically, and do not report a transient gateway error as expiry.
    const expiredListener = vi.fn();
    window.addEventListener("auth:session-expired", expiredListener);
    try {
      const refreshRetryFetch = vi
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 502, headers: new Headers(), json: async () => ({}) })
        .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), json: async () => ({ accessToken: "recovered-token" }) });
      globalThis.fetch = refreshRetryFetch as unknown as typeof fetch;
      await expect(api.refreshAccessToken()).rejects.toMatchObject({ status: 502, code: "REFRESH_UNAVAILABLE" });
      expect(refreshRetryFetch).toHaveBeenCalledTimes(1);
      expect(expiredListener).not.toHaveBeenCalled();

      // A later, explicit user retry is a separate attempt.
      await expect(api.refreshAccessToken()).resolves.toBe("recovered-token");
      expect(refreshRetryFetch).toHaveBeenCalledTimes(2);

      // Explicit 401 on /auth/refresh terminates session cleanly
      const rejectedRefreshFetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        headers: new Headers(),
        json: async () => ({ message: "Invalid refresh token" }),
      });
      globalThis.fetch = rejectedRefreshFetch as unknown as typeof fetch;
      await expect(api.refreshAccessToken()).resolves.toBeNull();
      expect(expiredListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("auth:session-expired", expiredListener);
    }
  });
});

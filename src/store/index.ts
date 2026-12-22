// ═══════════════════════════════════════════════════════
//  Zustand Store — Global Application State & API Sync
// ═══════════════════════════════════════════════════════

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import { generateId } from "@/utils";
import { api, formatApiErrorMessage } from "@/services/api";
import {
  beginPendingOperation,
  clearPendingOperation,
  clearUserPendingOperations,
} from "@/services/pending-operation";
import { normalizePayment } from "@/services/api/finance";
import { IS_TEST_ENV } from "./runtime";
import type {
  AdminUser,
  Specialist,
  Parent,
  Child,
  Service,
  Appointment,
  AttendanceRecord,
  Assessment,
  ProgressNote,
  Transaction,
  Payment,
  Notification,
  ActivityLog,
  ToastMessage,
  UserRole,
  BaseUser,
  ServiceAssignment,
  CreateServiceAssignmentInput,
  ParentAccount,
} from "@/types";

// ─── Auth State ───────────────────────────────────────────

interface AuthState {
  currentUser: (AdminUser | Specialist | Parent) | null;
  isAuthenticated: boolean;
  isRestoringSession: boolean;
  login: (
    identifier: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  expireSession: () => void;
  updateCurrentUser: (data: Partial<AdminUser | Specialist | Parent>) => void;
}

// ─── Data State ───────────────────────────────────────────

interface DataState {
  specialists: Specialist[];
  parents: Parent[];
  children: Child[];
  services: Service[];
  appointments: Appointment[];
  serviceAssignments: ServiceAssignment[];
  assignmentsLoading: boolean;
  assignmentsError: string | null;
  parentAccounts: Record<string, ParentAccount>;
  accountsError: string | null;
  attendance: AttendanceRecord[];
  assessments: Assessment[];
  progressNotes: ProgressNote[];
  transactions: Transaction[];
  payments: Payment[];
  notifications: Notification[];
  notificationsUnreadCount: number | null;
  notificationsMeta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null;
  activityLogs: ActivityLog[];
  clinicSettings: {
    clinicName: string;
    phone: string;
    address: string;
    workStart: string;
    workEnd: string;
  };
  isLoadingData: boolean;
  isInitialized: boolean;
  dataError: string | null;
}

// ─── UI State ─────────────────────────────────────────────

interface UIState {
  sidebarCollapsed: boolean;
  toasts: ToastMessage[];
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
  addToast: (toast: Omit<ToastMessage, "id">) => void;
  removeToast: (id: string) => void;
}

// ─── Actions ─────────────────────────────────────────────

interface Actions {
  // Sync
  fetchInitialData: () => Promise<void>;
  fetchParentAccount: (parentId: string) => Promise<ParentAccount | null>;

  fetchServiceAssignments: (childId: string) => Promise<void>;
  createServiceAssignment: (
    data: CreateServiceAssignmentInput,
    key: string,
  ) => Promise<ServiceAssignment>;
  extendServiceAssignment: (
    id: string,
    count: number,
    key: string,
  ) => Promise<void>;
  saveReception: (data: Record<string, unknown>, key: string) => Promise<void>;
  commitReception: (
    id: string,
    status: "PRESENT" | "ABSENT",
    note: string,
    key: string,
    expectedVersionOverride?: number,
  ) => Promise<void>;
  // Children
  createChild: (
    data: Omit<Child, "id" | "createdAt" | "status"> & { status?: Child["status"] },
  ) => Promise<Child>;
  updateChild: (id: string, data: Partial<Child>) => Promise<void>;
  archiveChild: (id: string) => Promise<void>;

  // Parents
  createParent: (
    data: Omit<Parent, "id" | "createdAt" | "status" | "childrenIds"> & {
      status?: Parent["status"];
      childrenIds?: string[];
    },
    password?: string,
  ) => Promise<Parent>;
  updateParent: (id: string, data: Partial<Parent>) => Promise<void>;
  deleteParent: (id: string) => Promise<void>;

  // Services
  createService: (
    data: Omit<Service, "id" | "createdAt" | "description" | "status"> & {
      description?: string;
      status?: Service["status"];
    },
  ) => Promise<Service>;
  updateService: (id: string, data: Partial<Service>) => Promise<void>;
  archiveService: (id: string) => Promise<void>;
  restoreService: (id: string) => Promise<void>;

  // Assessments
  createAssessment: (
    data: Omit<Assessment, "id" | "createdAt">,
  ) => Promise<Assessment>;

  // Progress Notes
  createProgressNote: (
    data: Omit<ProgressNote, "id" | "createdAt">,
  ) => Promise<ProgressNote>;

  // Payments
  recordPayment: (data: {
    parentId: string;
    childId?: string;
    amount: number;
    method: Payment["method"];
    date: string;
    notes?: string;
    createdBy: string;
    idempotencyKey?: string;
  }) => Promise<Payment>;
  markNotificationRead: (id: string) => Promise<boolean>;
  markNotificationUnread: (id: string) => Promise<boolean>;
  markAllNotificationsRead: (userId?: string, role?: UserRole) => Promise<boolean>;
  loadMoreNotifications: () => Promise<void>;

  // Activity log helper
  addActivityLog: (log: Omit<ActivityLog, "id" | "timestamp">) => void;

  // Clinic Settings & Reset
  updateClinicSettings: (
    settings: Partial<DataState["clinicSettings"]>,
  ) => Promise<void>;
}

// ─── Combined Store ───────────────────────────────────────

type Store = AuthState & DataState & UIState & Actions;

let _dataMutationSeq = 0;
let _assignmentRequestSeq = 0;
const _latestAssignmentRequestByChild = new Map<string, number>();
const _assignmentMutationSeqByChild = new Map<string, number>();
const _activeAssignmentRequests = new Set<number>();
const pendingNotificationUpdates = new Map<string, Promise<boolean>>();

function confirmNotificationReadState(
  id: string,
  isRead: boolean,
  get: () => Store,
  set: (update: (state: Store) => Partial<Store>) => void,
): Promise<boolean> {
  const sessionVersion = api.getSessionVersion();
  const actorId = get().currentUser?.authUserId || get().currentUser?.id;
  const target = get().notifications.find((item) => item.id === id);
  if (!actorId || !target) return Promise.resolve(false);
  const key = `${sessionVersion}:${actorId}:${id}`;
  const pending = pendingNotificationUpdates.get(key);
  if (pending) return pending;
  if (target.isRead === isRead) return Promise.resolve(true);
  const isCurrentSession = () =>
    api.getSessionVersion() === sessionVersion &&
    (get().currentUser?.authUserId || get().currentUser?.id) === actorId;
  const request = (async () => {
    try {
      if (isRead) await api.platform.markNotificationRead(id);
      else await api.platform.markNotificationUnread(id);
      if (!isCurrentSession()) return false;
      set((state) => {
        const changed = state.notifications.some(
          (item) => item.id === id && item.isRead !== isRead,
        );
        return {
          notifications: state.notifications.map((item) =>
            item.id === id ? { ...item, isRead } : item,
          ),
          notificationsUnreadCount:
            changed && typeof state.notificationsUnreadCount === "number"
              ? Math.max(0, state.notificationsUnreadCount + (isRead ? -1 : 1))
              : state.notificationsUnreadCount,
        };
      });
      return true;
    } catch (error) {
      if (isCurrentSession()) {
        get().addToast({
          type: "error",
          title: "Bildirishnoma holati saqlanmadi",
          description: formatApiErrorMessage(error),
        });
      }
      return false;
    }
  })();
  pendingNotificationUpdates.set(key, request);
  void request.then(() => pendingNotificationUpdates.delete(key));
  return request;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      // ── Auth ────────────────────────────────────────────
      currentUser: null,
      isAuthenticated: false,
      isRestoringSession: false,

      login: async (identifier, password) => {
        let phone = identifier.trim();
        const digitsOnly = phone.replace(/[^0-9]/g, "");
        if (digitsOnly.length === 9) {
          phone = `+998${digitsOnly}`;
        } else if (digitsOnly.length === 12 && digitsOnly.startsWith("998")) {
          phone = `+${digitsOnly}`;
        }

        try {
          // Attempt real NestJS backend login
          const res = await api.auth.login({ phone, password });
          if (res && res.accessToken) {
            const u = res.user;
            if (
              !u?.id ||
              !["SUPER_ADMIN", "ADMIN", "SPECIALIST", "PARENT"].includes(u.role)
            )
              throw new Error("Server foydalanuvchini tasdiqlamadi");
            const authUserId = u.authUserId || u.id;
            const currentUser: any = {
              id: authUserId,
              authUserId,
              fullName: u.fullName || "Foydalanuvchi",
              phone: u.phone || phone,
              role: u.role,
              status: u.status || "ACTIVE",
              createdAt: new Date().toISOString(),
              specialistId: u.specialistId ?? null,
              parentId: u.parentId ?? null,
              specialistLinkCode: u.specialistLinkCode ?? null,
            };
            set({ currentUser, isAuthenticated: true, isRestoringSession: false });
            get().addToast({
              type: "success",
              title: "Tizimga kirildi",
              description: `Xush kelibsiz, ${currentUser.fullName}`,
            });
            // Fetch live data from backend
            get().fetchInitialData();
            return { success: true };
          }
        } catch (err: any) {
          if (!IS_TEST_ENV) {
            console.warn("[Auth] Real backend login attempt response:", err);
          }

          const friendlyMsg =
            formatApiErrorMessage(err) ||
            "Telefon raqami yoki parol noto'g'ri";
          return { success: false, error: friendlyMsg };
        }

        return { success: false, error: "Telefon raqami yoki parol noto'g'ri" };
      },

      logout: () => {
        void api.auth.logout().catch(() => {
          get().addToast({
            type: "error",
            title: "Server sessiyasi yopilgani tasdiqlanmadi",
            description: "Hisobdan qurilmada chiqildi. Internetni tekshirib, serverga chiqishni qayta tasdiqlang.",
          });
        });
        get().expireSession();
      },

      expireSession: () => {
        const prevUserId =
          get().currentUser?.authUserId || get().currentUser?.id;
        api.invalidateSession();
        api.setRefreshToken(null);
        clearUserPendingOperations(prevUserId);
        set({
          currentUser: null,
          isAuthenticated: false,
          isRestoringSession: false,
          children: [],
          parents: [],
          specialists: [],
          services: [],
          appointments: [],
          serviceAssignments: [],
          assignmentsLoading: false,
          parentAccounts: {},
          accountsError: null,
          assignmentsError: null,

          attendance: [],
          assessments: [],
          transactions: [],
          payments: [],
          progressNotes: [],
          notifications: [],
          notificationsUnreadCount: null,
          notificationsMeta: null,
          activityLogs: [],
          isInitialized: false,
          isLoadingData: false,
        });
      },

      updateCurrentUser: (data) => {
        set((s) => {
          if (!s.currentUser) return s;
          const preservedAuthId =
            s.currentUser.authUserId || s.currentUser.id;
          const nextParentId =
            data.parentId !== undefined
              ? data.parentId
              : s.currentUser.parentId;
          const updated = {
            ...s.currentUser,
            ...data,
            id: preservedAuthId,
            authUserId: preservedAuthId,
            ...(nextParentId !== undefined ? { parentId: nextParentId } : {}),
          } as AdminUser | Specialist | Parent;
          if (
            s.currentUser.role === "SUPER_ADMIN" ||
            s.currentUser.role === "ADMIN"
          ) {
            return {
              currentUser: updated as AdminUser,
            };
          } else if (s.currentUser.role === "PARENT") {
            const parentProfileId = updated.parentId || s.currentUser.parentId;
            return {
              currentUser: updated as Parent,
              parents: s.parents.map((p) =>
                p.id === parentProfileId
                  ? ({ ...p, fullName: updated.fullName, phone: updated.phone } as Parent)
                  : p,
              ),
            };
          }
          return { currentUser: updated as AdminUser };
        });
      },
      specialists: [],
      parents: [],
      children: [],
      services: [],
      appointments: [],
      serviceAssignments: [],
      assignmentsLoading: false,
      assignmentsError: null,
      parentAccounts: {},
      accountsError: null,

      attendance: [],
      assessments: [],
      progressNotes: [],
      transactions: [],
      payments: [],
      notifications: [],
      notificationsUnreadCount: null,
      notificationsMeta: null,
      activityLogs: [],
      clinicSettings: {
        clinicName: "Bolalar Massaj & Reabilitatsiya Markazi",
        phone: "",
        address: "",
        workStart: "08:00",
        workEnd: "18:00",
      },
      isLoadingData: false,
      isInitialized: false,
      dataError: null,

      fetchParentAccount: async (parentId: string) => {
        if (!parentId || IS_TEST_ENV || !api.getToken()) return null;
        try {
          const value = await api.finance.getParentBalance(parentId);
          if (
            !Number.isFinite(value.balance) ||
            !Number.isFinite(value.debt) ||
            value.balance < 0 ||
            value.debt < 0 ||
            (value.balance > 0 && value.debt > 0)
          ) {
            return null;
          }
          const acct: ParentAccount = { ...value, parentId };
          set((s) => ({
            parentAccounts: { ...s.parentAccounts, [parentId]: acct },
          }));
          return acct;
        } catch {
          return null;
        }
      },

      // ── Live Backend Synchronization ───────────────────
      fetchInitialData: async () => {
        if (IS_TEST_ENV) {
          set({ isLoadingData: false, isInitialized: true });
          return;
        }

        const sessionVersion = api.getSessionVersion();
        let token = api.getToken();
        const restoringSession = !token && get().isAuthenticated;
        if (restoringSession) {
          set({ isRestoringSession: true, isLoadingData: true, dataError: null });
        }
        if (!token && get().isAuthenticated) {
          // Only a valid refresh token may recover a session. Never manufacture
          // a production session with hard-coded demo credentials.
          try {
            token = await api.refreshAccessToken();
          } catch (error) {
            if (api.getSessionVersion() !== sessionVersion) return;
            set({
              isLoadingData: false,
              isInitialized: false,
              dataError: formatApiErrorMessage(error),
            });
            return;
          }
        }

        if (api.getSessionVersion() !== sessionVersion) return;

        // If still no token, do not fire protected API requests without authorization
        if (!token) {
          set({
            isLoadingData: false,
            isInitialized: false,
            dataError: "Sessiya tugagan. Qayta tizimga kiring.",
          });
          return;
        }

        const fetchStartMutationSeq = _dataMutationSeq;
        set({ isLoadingData: true, dataError: null });
        try {
          let user = get().currentUser;
          if (user) {
            try {
              const me = await api.auth.getMe();
              if (api.getSessionVersion() !== sessionVersion) return;
              user = {
                ...user,
                role: me.role,
                fullName: me.fullName ?? user.fullName,
                phone: me.phone || user.phone,
                status: me.status ?? user.status,
                id: me.authUserId || me.id,
                authUserId: me.authUserId || me.id,
                specialistId: me.specialistId ?? user.specialistId ?? null,
                parentId: me.parentId ?? user.parentId ?? null,
                specialistLinkCode:
                  me.specialistLinkCode ?? user.specialistLinkCode ?? null,
              } as typeof user;
              set({ currentUser: user, isRestoringSession: false });
            } catch (error) {
              if (api.getSessionVersion() !== sessionVersion) return;
              if ((error as { status?: number })?.status === 401) {
                get().expireSession();
                return;
              }
              if ((error as { status?: number })?.status === 403) throw error;
              if (restoringSession) throw error;
              // Keep existing session user when /auth/me fails transiently (handled per call below)
            }
          }
          if (user?.role === "PARENT") {
            const profile = await api.parents.getMe();
            if (api.getSessionVersion() !== sessionVersion) return;
            if (!profile?.id || profile.id === "undefined")
              throw new Error("Ota-ona profili tasdiqlanmadi");
            const authUserId =
              profile.authUserId || user.authUserId || user.id;
            const resolvedParentId = profile.parentId || profile.id;
            user = {
              ...user,
              ...profile,
              id: authUserId,
              authUserId,
              parentId: resolvedParentId,
            };
            set({ currentUser: user });
          }
          const isParent = user?.role === "PARENT";
          const isAdmin =
            user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
          if (!isParent && !isAdmin) {
            set({ isLoadingData: false, isInitialized: true });
            return;
          }
          const emptyList = () => Promise.resolve([] as any[]);
          const parentsRequest = isAdmin
            ? api.parents.getAll({ limit: 100 })
            : emptyList();

          const childrenRequest = isParent
            ? api.portal.getMyChildren()
            : api.children.getAll({ limit: 100 });

          const assessmentsRequest = isParent
            ? api.portal.getMyAssessments()
            : api.clinical.getAssessments({ limit: 100 });
          const progressRequest = isParent
            ? api.portal.getMyProgress()
            : api.clinical.getProgress({ limit: 100 });

          const appointmentsRequest = api.workflow.enabled
            ? api.workflow.getAppointments()
            : emptyList();
          const attendanceRequest = isParent
            ? api.portal.getMyAttendances()
            : api.clinical.getAttendance({ limit: 100 });
          const validateAccount = (
            parentId: string,
            value: { balance: number; debt: number },
          ): ParentAccount => {
            if (
              !Number.isFinite(value.balance) ||
              !Number.isFinite(value.debt) ||
              value.balance < 0 ||
              value.debt < 0 ||
              (value.balance > 0 && value.debt > 0)
            ) {
              throw new Error("Oila hisobi serverda tasdiqlanmadi");
            }
            return { ...value, parentId };
          };
          const accountsRequest = isParent
            ? api.portal.getMyBalance().then((value) => {
                const pid = value.parentId || user!.parentId || user!.id;
                return {
                  [pid]: validateAccount(pid, value),
                };
              })
            : isAdmin
              ? Promise.all([
                  parentsRequest,
                  api.finance.getDebtorsPage({ page: 1, limit: 100 }).catch(() => ({ items: [] })),
                ]).then(async ([parents, debtorsPage]) => {
                  const accounts: Record<string, ParentAccount> = {};
                  for (const debtor of debtorsPage.items) {
                    if (debtor.parentId) {
                      accounts[debtor.parentId] = validateAccount(debtor.parentId, {
                        balance: debtor.balance,
                        debt: debtor.debt,
                      });
                    }
                  }
                  const recentParents = parents
                    .filter((p) => !accounts[p.id])
                    .slice(0, 25);
                  for (let index = 0; index < recentParents.length; index += 8) {
                    await Promise.all(
                      recentParents.slice(index, index + 8).map(async (parent) => {
                        const value = await api.finance.getParentBalance(parent.id);
                        accounts[parent.id] = validateAccount(parent.id, value);
                      }),
                    );
                  }
                  return accounts;
                })
              : Promise.resolve({});

          const results = await Promise.allSettled([
            childrenRequest,
            parentsRequest,
            emptyList(),
            api.services.getAll(),
            isParent
              ? api.portal.getMyPayments()
              : isAdmin
                ? api.finance.getPayments({ limit: 100 })
                : emptyList(),
            isAdmin ? api.finance.getTransactions() : emptyList(),
            isAdmin ? api.platform.getSettings() : Promise.resolve(null),
            api.platform.getNotificationsPage({ page: 1, limit: 100 }),
            isAdmin ? api.platform.getActivityLogs({ limit: 100 }) : emptyList(),
            assessmentsRequest,
            progressRequest,
            appointmentsRequest,
            attendanceRequest,
            accountsRequest,
          ]);

          const [
            childrenRes,
            parentsRes,
            specialistsRes,
            servicesRes,
            paymentsRes,
            transactionsRes,
            settingsRes,
            notificationsRes,
            activityLogsRes,
            assessmentsRes,
            progressRes,
            appointmentsRes,
            attendanceRes,
            accountsRes,
          ] = results;

          if (api.getSessionVersion() !== sessionVersion) return;

          const failures = results.filter(
            (result) => result.status === "rejected",
          );
          if (failures.length > 0) {
            console.warn(
              "[Store] fetchInitialData partial failures:",
              JSON.stringify(
                results
                  .map((r, idx) =>
                    r.status === "rejected"
                      ? { idx, reason: (r.reason as Error)?.message || String(r.reason) }
                      : null,
                  )
                  .filter(Boolean),
              ),
            );
          }
          const unauthorized = failures.some(
            (result) =>
              result.status === "rejected" &&
              (result.reason as any)?.status === 401,
          );
          if (unauthorized) {
            get().expireSession();
            return;
          }

          const syncError =
            failures.length > 0
              ? `${failures.length} ta bo'lim serverdan yangilanmadi. Ko'rsatilgan ayrim ma'lumotlar eskirgan bo'lishi mumkin.`
              : null;

          if (
            api.getSessionVersion() !== sessionVersion ||
            !get().isAuthenticated ||
            get().currentUser?.id !== user?.id ||
            get().currentUser?.role !== user?.role
          )
            return;

          set((state) => {
            const mutatedDuringFetch = _dataMutationSeq !== fetchStartMutationSeq;
            const mergeFresh = <T extends { id: string }>(
              fetched: T[],
              current: T[],
            ): T[] => {
              if (!mutatedDuringFetch) return fetched;
              const seen = new Set(fetched.map((item) => item.id));
              const localNew = current.filter((item) => !seen.has(item.id));
              return [...localNew, ...fetched];
            };
            let nextChildren =
              childrenRes.status === "fulfilled" &&
              Array.isArray(childrenRes.value)
                ? mergeFresh(childrenRes.value, state.children)
                : state.children;
            let nextParents =
              parentsRes.status === "fulfilled" &&
              Array.isArray(parentsRes.value)
                ? mergeFresh(parentsRes.value, state.parents)
                : state.parents;
            let nextSpecialists =
              specialistsRes.status === "fulfilled" &&
              Array.isArray(specialistsRes.value)
                ? specialistsRes.value
                : state.specialists;
            const nextServices =
              servicesRes.status === "fulfilled" &&
              Array.isArray(servicesRes.value)
                ? servicesRes.value
                : state.services;
            const nextPayments =
              paymentsRes.status === "fulfilled" &&
              Array.isArray(paymentsRes.value)
                ? paymentsRes.value
                : state.payments;
            const nextTransactions =
              transactionsRes.status === "fulfilled" &&
              Array.isArray(transactionsRes.value)
                ? transactionsRes.value
                : state.transactions;
            const notificationsPayload =
              notificationsRes.status === "fulfilled" && notificationsRes.value
                ? notificationsRes.value
                : null;
            const nextNotifications = Array.isArray(notificationsPayload)
              ? notificationsPayload
              : Array.isArray(notificationsPayload?.items)
                ? notificationsPayload.items
                : state.notifications;
            const nextUnreadCount =
              notificationsPayload &&
              !Array.isArray(notificationsPayload) &&
              typeof notificationsPayload.unreadCount === "number"
                ? notificationsPayload.unreadCount
                : state.notificationsUnreadCount;
            const nextNotificationsMeta =
              notificationsPayload &&
              !Array.isArray(notificationsPayload) &&
              notificationsPayload.meta
                ? notificationsPayload.meta
                : state.notificationsMeta;
            const nextLogs =
              activityLogsRes.status === "fulfilled" &&
              Array.isArray(activityLogsRes.value)
                ? activityLogsRes.value
                : state.activityLogs;
            const nextAssessments =
              assessmentsRes.status === "fulfilled" &&
              Array.isArray(assessmentsRes.value)
                ? assessmentsRes.value
                : state.assessments;
            const nextProgress =
              progressRes.status === "fulfilled" &&
              Array.isArray(progressRes.value)
                ? progressRes.value
                : state.progressNotes;

            const nextAppointments =
              appointmentsRes.status === "fulfilled" &&
              Array.isArray(appointmentsRes.value)
                ? appointmentsRes.value
                : state.appointments;

            // Ensure any child or specialist embedded in appointments is registered in local lookup maps
            const existingChildIds = new Set(nextChildren.map((c) => c.id));
            const extraChildren: Child[] = [];
            const existingSpecIds = new Set(nextSpecialists.map((s) => s.id));
            const extraSpecialists: Specialist[] = [];

            nextAppointments.forEach((apt) => {
              if (
                apt.childId &&
                !existingChildIds.has(apt.childId) &&
                apt.child
              ) {
                extraChildren.push({
                  id: apt.childId,
                  fullName: apt.child.fullName || apt.childName || "Bola",
                  firstName: apt.child.firstName,
                  lastName: apt.child.lastName,
                  dateOfBirth: apt.child.dateOfBirth || "",
                  gender: apt.child.gender || "MALE",
                  parentId: apt.parentId || apt.child.parentId || "",
                  status: "ACTIVE",
                  createdAt: apt.createdAt || new Date().toISOString(),
                } as Child);
                existingChildIds.add(apt.childId);
              }
              if (
                apt.specialistId &&
                !existingSpecIds.has(apt.specialistId) &&
                apt.specialist
              ) {
                extraSpecialists.push({
                  id: apt.specialistId,
                  fullName:
                    apt.specialist.fullName ||
                    apt.specialistName ||
                    "Mutaxassis",
                  specialization: apt.specialist.specialization || "Mutaxassis",
                  phone: apt.specialist.phone || "",
                  role: "SPECIALIST",
                  status: "ACTIVE",
                  createdAt: apt.createdAt || new Date().toISOString(),
                } as Specialist);
                existingSpecIds.add(apt.specialistId);
              }
            });

            if (extraChildren.length > 0)
              nextChildren = [...nextChildren, ...extraChildren];
            if (extraSpecialists.length > 0)
              nextSpecialists = [...nextSpecialists, ...extraSpecialists];

            const nextSettings =
              settingsRes.status === "fulfilled" && settingsRes.value
                ? {
                    clinicName:
                      settingsRes.value.centerName ||
                      state.clinicSettings.clinicName,
                    phone:
                      settingsRes.value.phone || state.clinicSettings.phone,
                    address:
                      settingsRes.value.address || state.clinicSettings.address,
                    workStart:
                      settingsRes.value.workingHours?.start ||
                      state.clinicSettings.workStart,
                    workEnd:
                      settingsRes.value.workingHours?.end ||
                      state.clinicSettings.workEnd,
                  }
                : state.clinicSettings;

            return {
              children: nextChildren,
              parents: nextParents,
              specialists: nextSpecialists,
              services: nextServices,
              appointments: nextAppointments,

              attendance:
                attendanceRes.status === "fulfilled"
                  ? attendanceRes.value
                  : state.attendance,
              parentAccounts:
                accountsRes.status === "fulfilled" ? accountsRes.value : {},
              accountsError:
                accountsRes.status === "rejected"
                  ? "Oila balansini serverdan tekshirib bo‘lmadi. Qayta yuklang."
                  : null,
              assessments: nextAssessments,
              progressNotes: nextProgress,
              payments: nextPayments,
              transactions: nextTransactions,
              notifications: nextNotifications,
              notificationsUnreadCount: nextUnreadCount,
              notificationsMeta: nextNotificationsMeta,
              activityLogs: nextLogs,
              clinicSettings: nextSettings,
              isLoadingData: false,
              isInitialized: true,
              dataError: syncError,
            };
          });
        } catch (err: any) {
          if (api.getSessionVersion() !== sessionVersion) return;
          console.warn("[Store] fetchInitialData error:", err);
          set({
            isLoadingData: false,
            dataError: formatApiErrorMessage(err) || "Ma’lumotlarni yuklashda xatolik",
          });
        }
      },

      // ── UI ──────────────────────────────────────────────
      sidebarCollapsed: false,
      toasts: [],

      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      toggleSidebar: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

      addToast: (toast) => {
        const id = generateId();
        set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
        const duration = toast.duration ?? 4000;
        setTimeout(() => get().removeToast(id), duration);
      },

      removeToast: (id) => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      },

      // ── Children Actions ─────────────────────────────────
      // ── Children Actions ─────────────────────────────────
      createChild: async (data) => {
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        try {
          const names = (data.fullName || "").trim().split(/\s+/).filter(Boolean);
          const firstName = names[0] || "";
          const lastName = names.slice(1).join(" ");
          const trimmedAddress = data.address?.trim();
          const trimmedNotes = data.notes?.trim();
          const created = await api.children.create({
            firstName,
            ...(lastName ? { lastName } : {}),
            birthDate: data.dateOfBirth || "2020-01-01",
            gender: data.gender,
            ...(trimmedAddress ? { address: trimmedAddress } : {}),
            ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          });

          if (!created?.id || created.id === "undefined")
            throw new Error("Bola serverda tasdiqlanmadi");
          const child: Child = { ...created };
          if (data.parentId && !created.parentId) {
            try {
              await api.children.linkParent(created.id, data.parentId, {
                relationship: "Ota/Ona",
                isPrimary: true,
              });
              child.parentId = data.parentId;
            } catch {
              get().addToast({
                type: "warning",
                title: "Bola yaratildi, ota-ona biriktirilmadi",
                description:
                  "Qayta bola yaratmang. Bola kartasini tahrirlab ota-onani biriktiring.",
                duration: 12000,
              });
            }
          }

          _dataMutationSeq += 1;
          set((s) => ({
            children: [child, ...s.children.filter((c) => c.id !== child.id)],
            parents: s.parents.map((p) =>
              p.id === child.parentId && !p.childrenIds.includes(child.id)
                ? { ...p, childrenIds: [...p.childrenIds, child.id] }
                : p,
            ),
          }));

          get().addActivityLog({
            actorId:
              get().currentUser?.authUserId ?? get().currentUser?.id ?? null,
            actorName: get().currentUser?.fullName ?? null,
            actorRole: (get().currentUser as BaseUser)?.role ?? null,
            action: "CREATE",
            entity: "child",
            entityId: child.id,
            description: `Yangi bola qo'shildi: ${child.fullName}`,
          });
          get().addToast({
            type: "success",
            title: "Bola qo'shildi",
            description: `${child.fullName} muvaffaqiyatli qo'shildi`,
          });
          return child;
        } catch (err: any) {
          console.error("[Store] createChild error:", err);
          throw err;
        }
      },

      updateChild: async (id, data) => {
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        try {
          const previous = get().children.find((c) => c.id === id);
          if (data.status !== undefined) {
            if (data.status === "ACTIVE") await api.children.restore(id);
            else if (data.status === "ARCHIVED") await api.children.archive(id);
            else throw new Error("Bu holatni server qo‘llamaydi");
            if (Object.keys(data).length === 1) {
              set((state) => ({
                children: state.children.map((c) =>
                  c.id === id ? { ...c, status: data.status! } : c,
                ),
              }));
              return;
            }
          }
          if (data.parentId && data.parentId !== previous?.parentId) {
            if (previous?.parentId)
              throw new Error(
                "Ota-onani almashtirish serverda moliyaviy tarix bilan tekshirilishi kerak",
              );
            await api.children.linkParent(id, data.parentId, {
              relationship: "Ota/Ona",
              isPrimary: true,
            });
          }
          const names = data.fullName
            ? data.fullName.trim().split(/\s+/).filter(Boolean)
            : undefined;
          await api.children.update(id, {
            firstName: names ? names[0] : undefined,
            lastName: names ? names.slice(1).join(" ") : undefined,
            birthDate: data.dateOfBirth,
            gender: data.gender,
            ...(data.address !== undefined ? { address: data.address.trim() } : {}),
            ...(data.notes !== undefined ? { notes: data.notes.trim() } : {}),
          });
          set((s) => ({
            children: s.children.map((c) =>
              c.id === id ? { ...c, ...data } : c,
            ),
          }));
          get().addToast({
            type: "success",
            title: "Yangilandi",
            description: "Bola ma'lumotlari yangilandi",
          });
        } catch (err: any) {
          console.error("[Store] updateChild error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description:
              formatApiErrorMessage(err) || "Bola ma'lumotlarini yangilab bo'lmadi",
          });
          throw err;
        }
      },

      archiveChild: async (id) => {
        try {
          await api.children.archive(id);
          set((s) => ({
            children: s.children.map((c) =>
              c.id === id ? { ...c, status: "ARCHIVED" } : c,
            ),
          }));
          get().addToast({
            type: "info",
            title: "Arxivlandi",
            description: "Bola arxivga o'tkazildi",
          });
        } catch (err: any) {
          console.error("[Store] archiveChild error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: formatApiErrorMessage(err) || "Arxivlab bo'lmadi",
          });
          throw err;
        }
      },

      // ── Parents Actions ──────────────────────────────────
      createParent: async (data, password) => {
        if (
          !password || password.length < 12 ||
          !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)
        ) {
          throw new Error("Parol kamida 12 ta belgi, katta harf, kichik harf va raqamdan iborat bo‘lishi kerak.");
        }
        try {
          const trimmedAddress = data.address?.trim();
          const trimmedNotes = data.notes?.trim();
          const created = await api.parents.create({
            fullName: data.fullName.trim(),
            phone: data.phone.trim(),
            password,
            ...(trimmedAddress ? { address: trimmedAddress } : {}),
            ...(trimmedNotes ? { notes: trimmedNotes } : {}),
          });

          if (!created?.id || created.id === "undefined")
            throw new Error("Server yozuvni tasdiqlamadi");
          const parent: Parent = created;

          set((s) => ({
            parents: [parent, ...s.parents.filter((p) => p.id !== parent.id)],
          }));
          get().addToast({
            type: "success",
            title: "Qo'shildi",
            description: `${parent.fullName} tizimga qo'shildi`,
          });
          return parent;
        } catch (err: any) {
          console.error("[Store] createParent error:", err);
          throw err;
        }
      },

      updateParent: async (id, data) => {
        const prev = get().parents.find((p) => p.id === id);
        try {
          const statusChanged =
            data.status !== undefined && data.status !== prev?.status;
          // Only update status when it actually changed
          if (statusChanged) {
            if (data.status === "ACTIVE") {
              if (prev?.status === "ARCHIVED") {
                await api.parents.restore(id);
              } else {
                await api.parents.activate(id);
              }
            } else if (data.status === "INACTIVE") {
              await api.parents.deactivate(id);
            } else if (data.status === "ARCHIVED") {
              await api.parents.archive(id);
            }
          }

          // Profile update — supports fullName, phone, address, notes (NOT status in body)
          const patchPayload: {
            fullName?: string;
            phone?: string;
            address?: string;
            notes?: string;
          } = {};
          if (data.fullName !== undefined)
            patchPayload.fullName = data.fullName;
          if (data.phone !== undefined) patchPayload.phone = data.phone;
          if (data.address !== undefined) patchPayload.address = data.address;
          if (data.notes !== undefined) patchPayload.notes = data.notes;

          let updatedParent: Parent | undefined;
          if (Object.keys(patchPayload).length > 0) {
            updatedParent = await api.parents.update(id, patchPayload);
          }

          set((s) => ({
            parents: s.parents.map((p) =>
              p.id === id ? { ...p, ...(updatedParent || {}), ...data } : p,
            ),
          }));
          get().addToast({
            type: "success",
            title:
              statusChanged && Object.keys(patchPayload).length === 0
                ? data.status === "ACTIVE"
                  ? prev?.status === "ARCHIVED"
                    ? "Arxivdan qaytarildi"
                    : "Faollashtirildi"
                  : "Nofaol qilindi"
                : "Ota-ona ma'lumotlari yangilandi",
          });
          return;
        } catch (err: any) {
          console.error("[Store] updateParent error:", err);
          if (prev) {
            set((s) => ({
              parents: s.parents.map((p) => (p.id === id ? prev : p)),
            }));
          }
          const friendlyMsg =
            err?.message?.includes("property") ||
            err?.message?.includes("should not exist")
              ? "Ota-ona ma'lumotlarini yangilab bo'lmadi. Qayta urinib ko'ring."
              : formatApiErrorMessage(err) || "Yangilab bo'lmadi";
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: friendlyMsg,
          });
          throw err;
        }
      },

      deleteParent: async (id) => {
        try {
          const parent = get().parents.find((p) => p.id === id);
          // Archive is the safe semantic — preserves children, balances, history
          await api.parents.archive(id);
          set((s) => ({
            parents: s.parents.map((p) =>
              p.id === id ? { ...p, status: "ARCHIVED" } : p,
            ),
          }));
          get().addToast({
            type: "info",
            title: "Ota-ona arxivlandi",
            description: parent
              ? `${parent.fullName} arxivga o'tkazildi`
              : undefined,
          });
        } catch (err: any) {
          console.error("[Store] deleteParent error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: formatApiErrorMessage(err) || "Arxivlab bo'lmadi",
          });
          throw err;
        }
      },

      // ── Service Actions ──────────────────────────────────
      createService: async (data) => {
        try {
          const trimmedDesc = data.description?.trim();
          const created = await api.services.create({
            name: data.name.trim(),
            ...(trimmedDesc ? { description: trimmedDesc } : {}),
            durationMinutes: data.durationMinutes,
            price: data.price,
          });

          if (!created?.id || created.id === "undefined")
            throw new Error("Server yozuvni tasdiqlamadi");
          const svc: Service = created;

          set((s) => ({
            services: [svc, ...s.services.filter((sv) => sv.id !== svc.id)],
          }));
          get().addToast({ type: "success", title: "Xizmat qo'shildi" });
          return svc;
        } catch (err: any) {
          console.error("[Store] createService error:", err);
          throw err;
        }
      },

      updateService: async (id, data) => {
        try {
          await api.services.update(id, {
            name: data.name?.trim(),
            ...(data.description !== undefined
              ? { description: data.description.trim() }
              : {}),
            durationMinutes: data.durationMinutes,
            price: data.price,
          });
          set((s) => ({
            services: s.services.map((sv) =>
              sv.id === id ? { ...sv, ...data } : sv,
            ),
          }));
          get().addToast({ type: "success", title: "Xizmat yangilandi" });
        } catch (err: any) {
          console.error("[Store] updateService error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: formatApiErrorMessage(err) || "Yangilab bo'lmadi",
          });
          throw err;
        }
      },

      archiveService: async (id) => {
        try {
          await api.services.archive(id);
          set((s) => ({
            services: s.services.map((sv) =>
              sv.id === id ? { ...sv, status: "ARCHIVED" } : sv,
            ),
          }));
          get().addToast({ type: "info", title: "Xizmat arxivlandi" });
        } catch (err: any) {
          console.error("[Store] archiveService error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: formatApiErrorMessage(err) || "Arxivlab bo'lmadi",
          });
          throw err;
        }
      },

      restoreService: async (id) => {
        try {
          await api.services.restore(id);
          set((s) => ({
            services: s.services.map((sv) =>
              sv.id === id ? { ...sv, status: "ACTIVE" } : sv,
            ),
          }));
          get().addToast({ type: "success", title: "Xizmat tiklandi" });
        } catch (err: any) {
          console.error("[Store] restoreService error:", err);
          get().addToast({
            type: "error",
            title: "Xatolik",
            description: formatApiErrorMessage(err) || "Qayta tiklab bo'lmadi",
          });
          throw err;
        }
      },
      fetchServiceAssignments: async (childId) => {
        const requestId = ++_assignmentRequestSeq;
        const sessionVersion = api.getSessionVersion();
        const actorId =
          get().currentUser?.authUserId || get().currentUser?.id || null;
        const mutationSeq = _assignmentMutationSeqByChild.get(childId) ?? 0;
        _latestAssignmentRequestByChild.set(childId, requestId);
        _activeAssignmentRequests.add(requestId);
        set({ assignmentsLoading: true, assignmentsError: null });
        try {
          const rows = await api.workflow.getAssignments(childId);
          const currentActorId =
            get().currentUser?.authUserId || get().currentUser?.id || null;
          if (
            api.getSessionVersion() !== sessionVersion ||
            currentActorId !== actorId ||
            _latestAssignmentRequestByChild.get(childId) !== requestId ||
            (_assignmentMutationSeqByChild.get(childId) ?? 0) !== mutationSeq
          ) {
            return;
          }
          set((s) => ({
            serviceAssignments: [
              ...s.serviceAssignments.filter((a) => a.childId !== childId),
              ...rows,
            ],
            assignmentsError: null,
          }));
        } catch (error) {
          const currentActorId =
            get().currentUser?.authUserId || get().currentUser?.id || null;
          if (
            api.getSessionVersion() === sessionVersion &&
            currentActorId === actorId &&
            _latestAssignmentRequestByChild.get(childId) === requestId &&
            (_assignmentMutationSeqByChild.get(childId) ?? 0) === mutationSeq
          ) {
            set({
              assignmentsError:
                error instanceof Error ? error.message : "Xizmatlar yuklanmadi",
            });
          }
        } finally {
          _activeAssignmentRequests.delete(requestId);
          set({ assignmentsLoading: _activeAssignmentRequests.size > 0 });
        }
      },
      createServiceAssignment: async (data, key) => {
        const user = get().currentUser;
        if (!user || !["SUPER_ADMIN", "ADMIN"].includes(user.role))
          throw new Error("Ruxsat yo‘q");
        const actorId = user.authUserId || user.id;
        const sessionVersion = api.getSessionVersion();
        const item = await api.workflow.createAssignment(data, key);
        const currentUser = get().currentUser;
        if (
          api.getSessionVersion() !== sessionVersion ||
          (currentUser?.authUserId || currentUser?.id) !== actorId
        )
          throw new Error("Sessiya o‘zgardi. Natijani qayta yuklab tekshiring.");
        if (item.childId !== data.childId || item.serviceId !== data.serviceId)
          throw new Error("Server boshqa xizmatni qaytardi");
        _assignmentMutationSeqByChild.set(
          data.childId,
          (_assignmentMutationSeqByChild.get(data.childId) ?? 0) + 1,
        );
        set((s) => ({
          serviceAssignments: [
            ...s.serviceAssignments.filter((a) => a.id !== item.id),
            item,
          ],
          assignmentsError: null,
        }));
        await get().fetchInitialData();
        return item;
      },
      extendServiceAssignment: async (id, count, key) => {
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        const item = await api.workflow.extendAssignment(id, count, key);
        if (item.id !== id) throw new Error("Server boshqa xizmatni qaytardi");
        set((s) => ({
          serviceAssignments: s.serviceAssignments.map((a) =>
            a.id === id ? item : a,
          ),
        }));
        await get().fetchInitialData();
      },
      saveReception: async (data, key) => {
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        const item = await api.workflow.createAppointment(data, key);
        set((s) => ({
          appointments: [
            ...s.appointments.filter((a) => a.id !== item.id),
            item,
          ],
        }));
      },
      commitReception: async (id, status, note, key, expectedVersionOverride) => {
        const actorId = get().currentUser?.id;
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        const appointment = get().appointments.find((a) => a.id === id);
        const expectedVersion = expectedVersionOverride ?? appointment?.version;
        if (expectedVersion === undefined || !Number.isInteger(expectedVersion))
          throw new Error(
            "Qabul versiyasi serverdan tasdiqlanmadi. Qayta yuklang.",
          );
        const result = await api.workflow.commitAttendance(id, {
          status,
          note,
          expectedVersion,
          idempotencyKey: key,
        });
        if (get().currentUser?.id !== actorId)
          throw new Error(
            "Sessiya o‘zgardi. Natijani qayta yuklab tekshiring.",
          );
        set((s) => ({
          appointments: s.appointments.map((a) =>
            a.id === id ? result.appointment : a,
          ),
          attendance: [
            ...s.attendance.filter((a) => a.appointmentId !== id),
            result.attendance,
          ],
          serviceAssignments: [
            ...s.serviceAssignments.filter(
              (a) => a.id !== result.assignment.id,
            ),
            result.assignment,
          ],
          parentAccounts: {
            ...s.parentAccounts,
            [result.parentAccount.parentId]: result.parentAccount,
          },
        }));
        // The journal is read back from the server, never manufactured locally.
        try {
          const transactions = await api.finance.getTransactions();
          if (get().currentUser?.id === actorId) set({ transactions });
        } catch {
          set({
            dataError:
              "Davomat saqlandi. Pul harakatlarini yangilash uchun qayta yuklang.",
          });
        }
      },

      createAssessment: async (data) => {
        try {
          const created = await api.clinical.createAssessment({
            childId: data.childId,
            specialistId: data.specialistId || undefined,
            movementScore: data.scores.movement,
            coordinationScore: data.scores.coordination,
            flexibilityScore: data.scores.flexibility,
            activityToleranceScore: data.scores.activityTolerance,
            sessionResponseScore: data.scores.sessionResponse,
            professionalObservation: data.professionalObservation,
          });
          const assessment: Assessment = { ...data, ...created };
          set((s) => ({
            assessments: [
              assessment,
              ...s.assessments.filter((item) => item.id !== assessment.id),
            ],
          }));
          get().addToast({ type: "success", title: "Baholash saqlandi" });
          return assessment;
        } catch (err: any) {
          get().addToast({
            type: "error",
            title: "Baholash saqlanmadi",
            description: formatApiErrorMessage(err),
          });
          throw err;
        }
      },

      // ── Progress Notes ───────────────────────────────────
      createProgressNote: async (data) => {
        try {
          const created = await api.clinical.createProgress({
            childId: data.childId,
            specialistId: data.specialistId,
            title: "Rivojlanish qaydi",
            description: data.note,
          });
          const note: ProgressNote = { ...data, ...created };
          set((s) => ({
            progressNotes: [
              note,
              ...s.progressNotes.filter((item) => item.id !== note.id),
            ],
          }));
          get().addToast({
            type: "success",
            title: "Rivojlanish qaydi saqlandi",
          });
          return note;
        } catch (err: any) {
          get().addToast({
            type: "error",
            title: "Rivojlanish qaydi saqlanmadi",
            description: formatApiErrorMessage(err),
          });
          throw err;
        }
      },

      // ── Payments ─────────────────────────────────────────
      recordPayment: async (data) => {
        const actorId = get().currentUser?.id;
        const sessionVersion = api.getSessionVersion();
        const isCurrentSession = () =>
          get().currentUser?.id === actorId && api.getSessionVersion() === sessionVersion;
        if (!["SUPER_ADMIN", "ADMIN"].includes(get().currentUser?.role || ""))
          throw new Error("Ruxsat yo‘q");
        if (
          !data.parentId ||
          !Number.isSafeInteger(data.amount) ||
          data.amount <= 0 ||
          data.amount > 2_000_000_000
        )
          throw new Error("Ota-ona va to‘lov summasini tekshiring");
        if (!api.workflow.familyTopUpEnabled)
          throw new Error(
            "Oila balansini to‘ldirish serverga hali ulanmagan. To‘lov qabul qilingani tasdiqlanmadi.",
          );
        const op = data.idempotencyKey
          ? null
          : beginPendingOperation({
              userId: actorId || "anon",
              scope: "payment-topup-store",
              operationId: `${data.parentId}:${data.amount}:${data.method}:${data.notes || ""}`,
              payload: {
                parentId: data.parentId,
                amount: data.amount,
                method: data.method,
                note: data.notes,
              },
            });
        const idempotencyKey = data.idempotencyKey || op!.idempotencyKey;
        const res: any = await api.workflow.topUp({
          parentId: data.parentId,
          amount: data.amount,
          method: data.method,
          note: data.notes,
          idempotencyKey,
        });
        if (op) {
          clearPendingOperation(
            actorId || "anon",
            "payment-topup-store",
            `${data.parentId}:${data.amount}:${data.method}:${data.notes || ""}`,
          );
        }
        const body = res?.data || res;
        if (!isCurrentSession())
          throw new Error(
            "Sessiya o‘zgardi. Natijani qayta yuklab tekshiring.",
          );
        if (
          !body?.payment?.id ||
          body.payment.parentId !== data.parentId ||
          Number(body.payment.amount) !== data.amount ||
          body.payment.method !== data.method ||
          !Number.isFinite(
            Date.parse(
              body.payment.paidAt ||
                body.payment.date ||
                body.payment.createdAt,
            ),
          ) ||
          !body.parentAccount ||
          body.parentAccount.parentId !== data.parentId
        )
          throw new Error(
            "To‘lov javobi to‘liq emas. Qayta yuklab tekshiring.",
          );
        const account = body.parentAccount;
        if (
          !Number.isFinite(account.balance) ||
          !Number.isFinite(account.debt) ||
          account.balance < 0 ||
          account.debt < 0 ||
          (account.balance > 0 && account.debt > 0)
        )
          throw new Error("Oila hisobi tasdiqlanmadi");
        const confirmed = normalizePayment(body.payment);
        set((s) => ({
          payments: [
            confirmed,
            ...s.payments.filter((p) => p.id !== confirmed.id),
          ],
          parentAccounts: { ...s.parentAccounts, [account.parentId]: account },
        }));
        try {
          const transactions = await api.finance.getTransactions();
          if (isCurrentSession()) set({ transactions });
        } catch {
          if (isCurrentSession()) set({
            dataError: "To‘lov saqlandi. Pul harakatlarini qayta yuklang.",
          });
        }
        if (!isCurrentSession())
          throw new Error("Sessiya o‘zgardi. Natijani qayta yuklab tekshiring.");
        return confirmed;
      },

      markNotificationRead: (id) => confirmNotificationReadState(id, true, get, set),

      markNotificationUnread: (id) => confirmNotificationReadState(id, false, get, set),

      markAllNotificationsRead: async (userId, role) => {
        const sessionVersion = api.getSessionVersion();
        const actorId = get().currentUser?.authUserId || get().currentUser?.id;
        if (!actorId) return false;
        const isAdmin = role === "SUPER_ADMIN" || role === "ADMIN";
        const authId =
          get().currentUser?.authUserId || userId || get().currentUser?.id;
        const submittedIds = new Set(get().notifications.map((n) => n.id));
        try {
          await api.platform.markAllNotificationsRead();
        } catch (error) {
          if (api.getSessionVersion() === sessionVersion) {
            get().addToast({
              type: "error",
              title: "Bildirishnomalar o'qilgan deb saqlanmadi",
              description: (error as Error)?.message || "Internetni tekshirib qayta urining.",
            });
          }
          return false;
        }
        if (api.getSessionVersion() !== sessionVersion || (get().currentUser?.authUserId || get().currentUser?.id) !== actorId) return false;
        set((s) => ({
          notifications: s.notifications.map((n) => {
            if (!submittedIds.has(n.id)) return n;
            if (isAdmin || !authId) {
              return { ...n, isRead: true };
            }
            if (n.userId === authId || !n.userId) {
              return { ...n, isRead: true };
            }
            return n;
          }),
          notificationsUnreadCount: s.notifications.filter((n) => !submittedIds.has(n.id) && !n.isRead).length,
        }));
        return true;
      },

      loadMoreNotifications: async () => {
        const meta = get().notificationsMeta;
        if (!meta || meta.page >= meta.totalPages) return;
        const nextPage = await api.platform.getNotificationsPage({
          page: meta.page + 1,
          limit: meta.limit,
        });
        set((s) => {
          const existing = new Map(s.notifications.map((n) => [n.id, n]));
          for (const item of nextPage.items) existing.set(item.id, item);
          return {
            notifications: [...existing.values()],
            notificationsMeta: nextPage.meta,
            notificationsUnreadCount: nextPage.unreadCount,
          };
        });
      },

      // ── Activity Log ──────────────────────────────────────
      addActivityLog: (log) => {
        const entry: ActivityLog = {
          ...log,
          id: generateId(),
          timestamp: new Date().toISOString(),
        };
        set((s) => ({ activityLogs: [entry, ...s.activityLogs] }));
      },

      // ── Clinic Settings & Reset ───────────────────────────
      updateClinicSettings: async (settings) => {
        try {
          await api.platform.updateSettings({
            centerName: settings.clinicName?.trim(),
            ...(settings.phone?.trim() ? { phone: settings.phone.trim() } : {}),
            ...(settings.address?.trim() ? { address: settings.address.trim() } : {}),
            workingHours:
              settings.workStart || settings.workEnd
                ? {
                    start: settings.workStart ?? get().clinicSettings.workStart,
                    end: settings.workEnd ?? get().clinicSettings.workEnd,
                  }
                : undefined,
          });
          set((s) => ({
            clinicSettings: { ...s.clinicSettings, ...settings },
          }));
          get().addToast({
            type: "success",
            title: "Sozlamalar saqlandi",
            description: "Markaz ma’lumotlari yangilandi",
          });
        } catch (err: any) {
          get().addToast({
            type: "error",
            title: "Sozlamalar saqlanmadi",
            description: formatApiErrorMessage(err),
          });
          throw err;
        }
      },
    }),
    {
      name: "massaj-crm-live-storage-v1",
      onRehydrateStorage: () => (state) => {
        // Clear any old mock demo data lingering in legacy keys
        if (typeof window !== "undefined") {
          try {
            const legacy = localStorage.getItem("massaj-crm-store");
            if (
              legacy &&
              (legacy.includes("201.7") ||
                legacy.includes("superadmin@demo.com"))
            ) {
              localStorage.removeItem("massaj-crm-store");
            }
          } catch {}
        }
        if (state) {
          if (state.isAuthenticated) {
            // Immediately verify the cookie session and fetch fresh live data.
            state.fetchInitialData();
          }
        }
      },
      partialize: (state) => ({
        currentUser: state.currentUser,
        isAuthenticated: state.isAuthenticated,
        sidebarCollapsed: state.sidebarCollapsed,
        clinicSettings: state.clinicSettings,
      }),
    },
  ),
);

// Convenience selectors (Shallow memoized to prevent render cascading)
export const useAuth = () => {
  return useStore(
    useShallow((s) => ({
      currentUser: s.currentUser,
      isAuthenticated: s.isAuthenticated,
      isRestoringSession: s.isRestoringSession,
      login: s.login,
      logout: s.logout,
      updateCurrentUser: s.updateCurrentUser,
    })),
  );
};

export const useToasts = () => {
  return useStore(
    useShallow((s) => ({
      toasts: s.toasts,
      addToast: s.addToast,
      removeToast: s.removeToast,
    })),
  );
};

export const useSidebar = () => {
  return useStore(
    useShallow((s) => ({
      collapsed: s.sidebarCollapsed,
      toggle: s.toggleSidebar,
      set: s.setSidebarCollapsed,
    })),
  );
};

// Helper (used inside store without import cycle)

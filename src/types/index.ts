// ═══════════════════════════════════════════════════════
//  MASSAJ CRM — Core Domain Types
//  Children's Massage & Rehabilitation Center
// ═══════════════════════════════════════════════════════

// ─── Shared Enums ───────────────────────────────────────

export type UserRole = "SUPER_ADMIN" | "ADMIN" | "SPECIALIST" | "PARENT";

export type EntityStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

export type Gender = "MALE" | "FEMALE";

export type AppointmentStatus =
  | "SCHEDULED"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";


export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "NO_SHOW";

export type TransactionType =
  | "PAYMENT"
  | "SESSION_CHARGE"
  | "REFUND"
  | "ADJUSTMENT"
  | "EXPENSE";

export type TransactionDirection = "IN" | "OUT";

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER";

// ─── User / Auth ─────────────────────────────────────────

export interface BaseUser {
  id: string;
  authUserId?: string;
  fullName: string;
  phone: string;
  role: UserRole;
  status: EntityStatus;
  avatar?: string;
  createdAt: string;
  specialistId?: string | null;
  parentId?: string | null;
  specialistLinkCode?: "OWNER_SPECIALIST_LINK_REQUIRED" | null;
}

export interface AdminUser extends BaseUser {
  role: "SUPER_ADMIN" | "ADMIN";
  lastLogin?: string;
}

// ─── Specialist ───────────────────────────────────────────

export interface Specialist extends BaseUser {
  role: "SPECIALIST";
  specialization: string;
  specialistId?: string | null;
  user?: {
    id?: string;
    fullName?: string;
    phone?: string;
    avatar?: string;
  };
}

// ─── Parent ───────────────────────────────────────────────

export interface Parent extends BaseUser {
  role: "PARENT";
  parentId?: string;
  childrenIds: string[];
  childrenCount?: number;
  address?: string;
  notes?: string;
}

// ─── Child ────────────────────────────────────────────────

export interface Child {
  id: string;
  childId?: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  dateOfBirth: string; // ISO date
  gender: Gender;
  parentId: string;
  primaryParentId?: string | null;
  childParentId?: string;
  phone?: string;
  address?: string;
  emergencyContact?: string;
  status: EntityStatus;
  notes?: string;
  createdAt: string;
  avatar?: string;
  diagnosis?: string; // Non-diagnostic; just admin notes
  allergies?: string;
}

// ─── Service ─────────────────────────────────────────────

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: number; // UZS
  status: EntityStatus;
  createdAt: string;
}

// ─── Appointment ─────────────────────────────────────────

export interface Appointment {
  id: string;
  childId: string;
  parentId: string;
  specialistId: string;
  serviceId: string;
  date: string; // ISO date
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  child?: Partial<Child>;
  childName?: string;
  specialist?: Partial<Specialist>;
  specialistName?: string;
  service?: Partial<Service>;
  serviceName?: string;
  assignmentId?: string;
  price?: number;
  durationMinutes?: number;
  actualArrivalTime?: string | null;
  attendanceStatus?: AttendanceStatus;
  version?: number;
}

export interface ServiceAssignment {
  id: string;
  childId: string;
  parentId: string;
  serviceId: string;
  serviceName?: string;
  price: number;
  durationMinutes: number;
  totalSessions: number;
  completedSessions: number;
  startDate: string;
  workingDays: number[];
  startTime?: string | null;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  createdAt: string;
}

export interface CreateServiceAssignmentInput {
  childId: string;
  serviceId: string;
  totalSessions: number;
  startDate: string;
  workingDays: number[];
  startTime?: string | null;
}

export interface ParentAccount {
  parentId: string;
  balance: number;
  debt: number;
}

// ─── Session ──────────────────────────────────────────────


// ─── Attendance ───────────────────────────────────────────

export interface AttendanceRecord {
  id: string;
  childId: string;
  appointmentId?: string;
  specialistId: string;
  date: string; // ISO date
  status: AttendanceStatus;
  note?: string;
  createdAt: string;
}

// ─── Assessment ───────────────────────────────────────────

export interface AssessmentScores {
  movement: number | null; // 1-5 scale or null if not recorded
  coordination: number | null;
  flexibility: number | null;
  activityTolerance: number | null;
  sessionResponse: number | null;
}

export interface AssessmentLegacyText {
  movement: string | null;
  coordination: string | null;
  flexibility: string | null;
  activityTolerance: string | null;
  sessionResponse: string | null;
}

export interface Assessment {
  id: string;
  childId: string;
  childName?: string;
  child?: Partial<Child>;
  specialistId: string;
  specialistName?: string;
  specialist?: Partial<Specialist>;
  sessionId?: string;
  scores: AssessmentScores;
  legacyText?: AssessmentLegacyText;
  professionalObservation: string;
  assessedAt?: string;
  assessmentDate?: string;
  date: string;
  createdAt: string;
}

// ─── Progress ─────────────────────────────────────────────

export interface ProgressAuthor {
  id: string;
  fullName: string;
  role: UserRole;
}

export interface ProgressNote {
  id: string;
  childId: string;
  childName?: string;
  child?: Partial<Child>;
  specialistId: string;
  specialistName?: string;
  specialist?: Partial<Specialist>;
  recordedBy?: string | null;
  authorUserId?: string | null;
  author?: ProgressAuthor | null;
  sessionId?: string;
  note: string;
  occurredAt?: string;
  progressDate?: string;
  date: string;
  createdAt: string;
}

// ─── Finance ──────────────────────────────────────────────

export interface Transaction {
  id: string;
  type: TransactionType;
  direction: TransactionDirection;
  amount: number; // UZS
  childId?: string;
  parentId?: string;
  sessionId?: string;
  appointmentId?: string;
  paymentId?: string;
  description: string;
  date: string; // ISO datetime
  createdAt: string;
  createdBy: string; // userId
}

export interface Payment {
  id: string;
  parentId: string;
  parentName?: string;
  parentPhone?: string;
  parent?: Partial<Parent>;
  childId?: string;
  childName?: string;
  child?: Partial<Child>;
  amount: number; // UZS
  method: PaymentMethod;
  status?: string;
  date: string;
  paidAt?: string;
  note?: string;
  notes?: string;
  idempotencyKey?: string;
  transactionId: string;
  createdBy: string;
  createdAt: string;
}

// ─── Notifications ───────────────────────────────────────

export type NotificationType =
  | "appointment"
  | "payment"
  | "debt"
  | "schedule"
  | "session"
  | "assessment"
  | "progress"
  | "system"
  | "security";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string | null;
  relatedEntity?: {
    type: string;
    id: string | null;
  } | null;
  createdAt: string;
}

// ─── Activity Logs ────────────────────────────────────────

export type ActivityAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "ARCHIVE"
  | "RESTORE"
  | "LOGIN"
  | "LOGOUT"
  | "COMPLETE"
  | "CANCEL"
  | "PAYMENT"
  | (string & {});

export type ActivityEntity =
  | "child"
  | "parent"
  | "specialist"
  | "admin"
  | "employee"
  | "appointment"
  | "session"
  | "payment"
  | "service"
  | "assessment"
  | "user"
  | (string & {});

export interface ActivityLog {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: UserRole | null;
  action: ActivityAction;
  entity: ActivityEntity;
  entityId: string | null;
  description: string;
  timestamp: string;
}

// ─── Analytics & Pagination ───────────────────────────────

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface DebtorSummary {
  parentId: string;
  debt: number;
  balance: number;
  net: number;
  parent: {
    id: string;
    fullName: string;
    phone: string;
  };
  children: Array<{
    id: string;
    firstName: string;
    lastName: string;
    fullName: string;
  }>;
}

export interface DashboardAnalytics {
  timeZone: string;
  localToday: string;
  activeChildren: number;
  activeSpecialists: number;
  todayAppointments: number;
  todayPresent: number;
  todayAbsent: number;
  todayPending: number;
  todayAttendanceSummary: {
    total: number;
    present: number;
    absent: number;
    pending: number;
  };
  todayReceipts: number;
  monthlyReceipts: number;
  totalReceipts: number;
  todayPerformedServiceFees: number;
  monthlyPerformedServiceFees: number;
  netPerformedServiceFees: number;
  grossPerformedServiceFees: number;
  totalChargeReversals: number;
  totalRefunds: number;
  familyDebt: number;
  debtorCount: number;
  familyDepositCredit: number;
  attendanceRate: string;
  absenceRate: string;
  noShowRate: string;
}

// ─── UI State Types ──────────────────────────────────────

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "warning" | "info";
  title: string;
  description?: string;
  duration?: number;
}

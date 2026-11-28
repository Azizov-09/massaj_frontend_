import type { ApiClient } from './client';
import { getAllPages } from './pagination';
import type { CreateAssessmentDto, CreateProgressDto } from './types';
import type { AttendanceRecord, Assessment, ProgressNote } from '@/types';

export function normalizeAttendance(raw: any): AttendanceRecord {
  if (!raw) return raw;
  return {
    id: String(raw.id),
    appointmentId: raw.appointmentId ? String(raw.appointmentId) : undefined,
    childId: String(raw.childId || raw.appointment?.childId || ''),
    specialistId: String(raw.specialistId || raw.appointment?.specialistId || ''),
    date: raw.date ? (typeof raw.date === 'string' ? raw.date.split('T')[0] : new Date(raw.date).toISOString().split('T')[0]) : (raw.createdAt ? raw.createdAt.split('T')[0] : new Date().toISOString().split('T')[0]),
    status: raw.status || 'PRESENT',
    note: raw.note,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function toNullableScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
  }
  return null;
}

export function normalizeAssessment(raw: any): Assessment {
  if (!raw) return raw;
  const childFullName = raw.child?.fullName ||
    (raw.child?.firstName ? `${raw.child.firstName} ${raw.child.lastName || ''}`.trim() : raw.childName);
  const specFullName = raw.specialist?.fullName ||
    raw.specialist?.user?.fullName ||
    (raw.specialist?.firstName ? `${raw.specialist.firstName} ${raw.specialist.lastName || ''}`.trim() : raw.specialistName);

  const rawDate = raw.assessedAt || raw.assessmentDate || raw.date || raw.createdAt;
  const dateFormatted = rawDate
    ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : new Date(rawDate).toISOString().split('T')[0])
    : new Date().toISOString().split('T')[0];

  const movementScore = toNullableScore(raw.movementScore ?? raw.scores?.movement ?? raw.movement);
  const coordinationScore = toNullableScore(raw.coordinationScore ?? raw.scores?.coordination ?? raw.coordination);
  const flexibilityScore = toNullableScore(raw.flexibilityScore ?? raw.scores?.flexibility ?? raw.flexibility);
  const activityToleranceScore = toNullableScore(raw.activityToleranceScore ?? raw.scores?.activityTolerance ?? raw.activityTolerance);
  const sessionResponseScore = toNullableScore(raw.sessionResponseScore ?? raw.scores?.sessionResponse ?? raw.sessionResponse);

  return {
    id: String(raw.id),
    childId: String(raw.childId || raw.child?.id || raw.child_id || ''),
    childName: childFullName || undefined,
    child: raw.child || undefined,
    specialistId: String(raw.specialistId || raw.specialist?.id || raw.specialist_id || ''),
    specialistName: specFullName || undefined,
    specialist: raw.specialist || undefined,
    sessionId: raw.sessionId ? String(raw.sessionId) : undefined,
    scores: {
      movement: movementScore,
      coordination: coordinationScore,
      flexibility: flexibilityScore,
      activityTolerance: activityToleranceScore,
      sessionResponse: sessionResponseScore,
    },
    legacyText: {
      movement: raw.legacyText?.movement ?? (typeof raw.movement === 'string' ? raw.movement : null),
      coordination: raw.legacyText?.coordination ?? (typeof raw.coordination === 'string' ? raw.coordination : null),
      flexibility: raw.legacyText?.flexibility ?? (typeof raw.flexibility === 'string' ? raw.flexibility : null),
      activityTolerance: raw.legacyText?.activityTolerance ?? (typeof raw.activityTolerance === 'string' ? raw.activityTolerance : null),
      sessionResponse: raw.legacyText?.sessionResponse ?? (typeof raw.sessionResponse === 'string' ? raw.sessionResponse : null),
    },
    professionalObservation: raw.professionalObservation || raw.observation || '',
    assessedAt: raw.assessedAt || undefined,
    assessmentDate: raw.assessmentDate || raw.assessedAt || undefined,
    date: dateFormatted,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function normalizeProgress(raw: any): ProgressNote {
  if (!raw) return raw;
  const childFullName = raw.child?.fullName ||
    (raw.child?.firstName ? `${raw.child.firstName} ${raw.child.lastName || ''}`.trim() : raw.childName);
  const specFullName = raw.specialist?.fullName ||
    raw.specialist?.user?.fullName ||
    (raw.specialist?.firstName ? `${raw.specialist.firstName} ${raw.specialist.lastName || ''}`.trim() : raw.specialistName);

  const rawDate = raw.occurredAt || raw.progressDate || raw.date || raw.createdAt;
  const dateFormatted = rawDate
    ? (typeof rawDate === 'string' ? rawDate.split('T')[0] : new Date(rawDate).toISOString().split('T')[0])
    : new Date().toISOString().split('T')[0];

  const authorObj =
    raw.author && typeof raw.author === 'object'
      ? {
          id: String(raw.author.id),
          fullName: String(raw.author.fullName || ''),
          role: raw.author.role,
        }
      : raw.createdBy && typeof raw.createdBy === 'object'
        ? {
            id: String(raw.createdBy.id),
            fullName: String(raw.createdBy.fullName || ''),
            role: raw.createdBy.role,
          }
        : null;

  const recordedBy: string | null =
    typeof raw.recordedBy === 'string'
      ? raw.recordedBy
      : raw.recordedBy && typeof raw.recordedBy === 'object'
        ? (typeof raw.recordedBy.fullName === 'string' ? raw.recordedBy.fullName : null)
        : authorObj?.fullName || null;

  return {
    id: String(raw.id),
    childId: String(raw.childId || raw.child?.id || raw.child_id || ''),
    childName: childFullName || undefined,
    child: raw.child || undefined,
    specialistId: String(raw.specialistId || raw.specialist?.id || raw.specialist_id || ''),
    specialistName: specFullName || undefined,
    specialist: raw.specialist || undefined,
    recordedBy,
    authorUserId: raw.authorUserId ?? raw.createdById ?? authorObj?.id ?? null,
    author: authorObj,
    sessionId: raw.sessionId ? String(raw.sessionId) : undefined,
    note: raw.description || raw.note || raw.title || '',
    occurredAt: raw.occurredAt || undefined,
    progressDate: raw.progressDate || raw.occurredAt || undefined,
    date: dateFormatted,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export class ClinicalApi {
  constructor(private client: ApiClient) {}

  // ── Assessments ──
  public async getAssessments(params?: {
    childId?: string;
    specialistId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<Assessment[]> {
    return getAllPages(this.client, '/assessments', params, normalizeAssessment);
  }

  public async createAssessment(dto: CreateAssessmentDto): Promise<Assessment> {
    const res = await this.client.post<any>('/assessments', dto);
    const item = res?.data || res;
    return normalizeAssessment(item);
  }

  // ── Progress Notes ──
  public async getProgress(params?: {
    childId?: string;
    specialistId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<ProgressNote[]> {
    return getAllPages(this.client, '/progress', params, normalizeProgress);
  }

  public async createProgress(dto: CreateProgressDto): Promise<ProgressNote> {
    const res = await this.client.post<any>('/progress', dto);
    const item = res?.data || res;
    return normalizeProgress(item);
  }

  // ── Attendance ──
  public async getAttendance(params?: {
    childId?: string;
    specialistId?: string;
    appointmentId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<AttendanceRecord[]> {
    return getAllPages(this.client, '/attendance', params, normalizeAttendance);
  }
}

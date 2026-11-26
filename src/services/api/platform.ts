import type { ApiClient } from './client';
import { getAllPages, getPaginatedPage } from './pagination';
import type { UpdateSettingsDto } from './types';
import type {
  ActivityLog,
  Notification,
  NotificationType,
  PaginatedResult,
} from '@/types';

const ALLOWED_NOTIFICATION_TYPES = new Set<NotificationType>([
  'appointment',
  'payment',
  'debt',
  'schedule',
  'session',
  'assessment',
  'progress',
  'system',
  'security',
]);

function normalizeNotificationType(rawType: unknown): NotificationType {
  if (typeof rawType !== 'string') return 'system';
  const lowered = rawType.trim().toLowerCase();
  if (lowered === 'announcement') return 'system';
  return ALLOWED_NOTIFICATION_TYPES.has(lowered as NotificationType)
    ? (lowered as NotificationType)
    : 'system';
}

export function normalizeNotification(raw: any): Notification {
  if (!raw) return raw;
  const relatedEntity =
    raw.relatedEntity && typeof raw.relatedEntity === 'object'
      ? {
          type: String(raw.relatedEntity.type || '').toLowerCase(),
          id:
            raw.relatedEntity.id !== undefined && raw.relatedEntity.id !== null
              ? String(raw.relatedEntity.id)
              : null,
        }
      : typeof raw.relatedEntityType === 'string' && raw.relatedEntityType
        ? {
            type: String(raw.relatedEntityType).toLowerCase(),
            id:
              raw.relatedEntityId !== undefined && raw.relatedEntityId !== null
                ? String(raw.relatedEntityId)
                : null,
          }
        : null;

  const isRead =
    typeof raw.isRead === 'boolean'
      ? raw.isRead
      : raw.readAt !== undefined
        ? raw.readAt !== null
        : Boolean(raw.read);

  return {
    id: String(raw.id),
    userId: String(raw.userId || raw.recipientUserId || ''),
    type: normalizeNotificationType(raw.type),
    title: raw.title || 'Bildirishnoma',
    message: raw.message || raw.body || '',
    isRead,
    readAt: raw.readAt ?? null,
    relatedEntity,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function normalizeActivityLog(raw: any): ActivityLog {
  if (!raw) return raw;
  const actorIdRaw = raw.actorId !== undefined ? raw.actorId : raw.userId;
  const actorNameRaw =
    raw.actorName !== undefined
      ? raw.actorName
      : (raw.userName ?? raw.user?.fullName ?? null);
  const actorRoleRaw =
    raw.actorRole !== undefined
      ? raw.actorRole
      : (raw.userRole ?? raw.user?.role ?? null);

  return {
    id: String(raw.id),
    actorId:
      actorIdRaw === null || actorIdRaw === undefined ? null : String(actorIdRaw),
    actorName:
      actorNameRaw === null || actorNameRaw === undefined
        ? null
        : String(actorNameRaw),
    actorRole: actorRoleRaw ?? null,
    action: raw.action || 'UPDATE',
    entity: raw.entity || 'system',
    entityId:
      raw.entityId === null || raw.entityId === undefined
        ? null
        : String(raw.entityId),
    description: raw.description || raw.message || '',
    timestamp: raw.timestamp || raw.createdAt || new Date().toISOString(),
  };
}

export class PlatformApi {
  constructor(private client: ApiClient) {}

  // ── Settings ──
  public async getSettings(): Promise<any> {
    const res = await this.client.get<any>('/settings');
    return res?.data || res;
  }

  public async updateSettings(dto: UpdateSettingsDto): Promise<any> {
    const res = await this.client.patch<any>('/settings', dto);
    return res?.data || res;
  }

  // ── Activity Logs ──
  public async getActivityLogsPage(params?: {
    page?: number;
    limit?: number;
    entity?: string;
    action?: string;
  }): Promise<PaginatedResult<ActivityLog>> {
    const res = await getPaginatedPage(
      this.client,
      '/activity-logs',
      params,
      normalizeActivityLog,
    );
    return { items: res.items, meta: res.meta };
  }

  public async getActivityLogs(params?: {
    page?: number;
    limit?: number;
    entity?: string;
    action?: string;
  }): Promise<ActivityLog[]> {
    if (params?.page !== undefined) {
      const pageRes = await this.getActivityLogsPage(params);
      return pageRes.items;
    }
    return getAllPages(
      this.client,
      '/activity-logs',
      { ...params, limit: params?.limit ?? 100 },
      normalizeActivityLog,
    );
  }

  // ── Notifications ──
  public async getNotificationsPage(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Notification> & { unreadCount: number }> {
    const res = await getPaginatedPage(
      this.client,
      '/notifications',
      { page: params?.page ?? 1, limit: Math.min(100, params?.limit ?? 50) },
      normalizeNotification,
    );
    const rawEnvelope =
      res.raw && typeof res.raw === 'object'
        ? (res.raw as { unreadCount?: unknown; data?: { unreadCount?: unknown } })
        : undefined;
    const rawUnread = Number(
      rawEnvelope?.unreadCount ?? rawEnvelope?.data?.unreadCount,
    );
    const unreadCount = Number.isFinite(rawUnread)
      ? rawUnread
      : res.items.filter((item) => !item.isRead).length;
    return { items: res.items, meta: res.meta, unreadCount };
  }

  public async getNotifications(params?: {
    page?: number;
    limit?: number;
  }): Promise<Notification[]> {
    if (params?.page !== undefined) {
      const pageRes = await this.getNotificationsPage(params);
      return pageRes.items;
    }
    return getAllPages(
      this.client,
      '/notifications',
      { limit: params?.limit ?? 50 },
      normalizeNotification,
    );
  }

  public async markNotificationRead(id: string): Promise<void> {
    await this.client.patch(`/notifications/${id}/read`);
  }

  public async markNotificationUnread(id: string): Promise<void> {
    await this.client.patch(`/notifications/${id}/unread`);
  }

  public async markAllNotificationsRead(): Promise<void> {
    await this.client.patch('/notifications/read-all');
  }
}

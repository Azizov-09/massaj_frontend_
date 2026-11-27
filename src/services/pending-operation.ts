import { generateId } from "@/utils";

export interface PendingOperationRecord<TPayload = Record<string, unknown>> {
  scope: string;
  userId: string;
  operationId: string;
  idempotencyKey: string;
  expectedVersion?: number;
  payload: TPayload;
  signature: string;
  createdAt: string;
}

const STORAGE_PREFIX = "crm-pending:";
const RECORD_PREFIX = "crm-pending-op:";
const memory = new Map<string, string>();
const recordMemory = new Map<string, PendingOperationRecord<any>>();

function fnv1a(value: string): string {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function storageKey(scope: string, signature: string) {
  return `${STORAGE_PREFIX}${scope}:${fnv1a(signature)}`;
}

function recordStorageKey(userId: string, scope: string, operationId: string) {
  return `${RECORD_PREFIX}${encodeURIComponent(userId || "anon")}:${scope}:${encodeURIComponent(operationId)}`;
}

export function pendingOperation(scope: string, signature: string): string {
  const key = storageKey(scope, signature);
  try {
    const previous = sessionStorage.getItem(key);
    if (previous) return previous;
  } catch {
    /* In-memory fallback for restricted browser storage. */
  }
  const value = memory.get(key) || generateId();
  memory.set(key, value);
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* Retry still works in this page. */
  }
  return value;
}

export function finishOperation(scope: string, signature: string) {
  const key = storageKey(scope, signature);
  memory.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* No persisted entry. */
  }
}

export function getPendingOperation<TPayload = Record<string, unknown>>(
  userId: string,
  scope: string,
  operationId: string,
): PendingOperationRecord<TPayload> | null {
  if (!userId) return null;
  const key = recordStorageKey(userId, scope, operationId);
  const inMemory = recordMemory.get(key);
  if (inMemory && inMemory.userId === userId) {
    return inMemory as PendingOperationRecord<TPayload>;
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingOperationRecord<TPayload>;
    if (
      parsed &&
      parsed.userId === userId &&
      parsed.scope === scope &&
      parsed.operationId === operationId &&
      typeof parsed.idempotencyKey === "string"
    ) {
      recordMemory.set(key, parsed);
      return parsed;
    }
  } catch {
    /* Ignore malformed persisted entry */
  }
  return null;
}

/**
 * Starts or reuses a pending operation across lost responses, background
 * refetches (preserving original expectedVersion & payload), and reloads.
 */
export function beginPendingOperation<TPayload = Record<string, unknown>>(params: {
  userId: string;
  scope: string;
  operationId: string;
  payload: TPayload;
  expectedVersion?: number;
}): PendingOperationRecord<TPayload> {
  const existing = getPendingOperation<TPayload>(
    params.userId,
    params.scope,
    params.operationId,
  );
  if (existing) {
    return existing;
  }

  const record: PendingOperationRecord<TPayload> = {
    scope: params.scope,
    userId: params.userId,
    operationId: params.operationId,
    idempotencyKey: generateId(),
    ...(params.expectedVersion !== undefined
      ? { expectedVersion: params.expectedVersion }
      : {}),
    payload: params.payload,
    signature: JSON.stringify({
      scope: params.scope,
      operationId: params.operationId,
      expectedVersion: params.expectedVersion,
      payload: params.payload,
    }),
    createdAt: new Date().toISOString(),
  };

  const key = recordStorageKey(params.userId, params.scope, params.operationId);
  recordMemory.set(key, record);
  try {
    sessionStorage.setItem(key, JSON.stringify(record));
  } catch {
    /* In-memory record remains active for this tab */
  }
  return record;
}

export function clearPendingOperation(
  userId: string,
  scope: string,
  operationId: string,
) {
  if (!userId) return;
  const key = recordStorageKey(userId, scope, operationId);
  recordMemory.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Ignored */
  }
}

export function listPendingOperationsForUser(
  userId: string,
  scope?: string,
): PendingOperationRecord[] {
  if (!userId) return [];
  const results = new Map<string, PendingOperationRecord>();
  for (const [key, record] of recordMemory.entries()) {
    if (record.userId === userId && (!scope || record.scope === scope)) {
      results.set(key, record);
    }
  }
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const storageKeyName = sessionStorage.key(i);
      if (!storageKeyName || !storageKeyName.startsWith(RECORD_PREFIX)) continue;
      const raw = sessionStorage.getItem(storageKeyName);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as PendingOperationRecord;
      if (
        parsed?.userId === userId &&
        (!scope || parsed.scope === scope) &&
        !results.has(storageKeyName)
      ) {
        results.set(storageKeyName, parsed);
      }
    }
  } catch {
    /* Ignored */
  }
  return Array.from(results.values());
}

export function clearUserPendingOperations(userId?: string) {
  const userTag = userId ? `:${userId}:` : null;
  const encodedUserPrefix = userId
    ? `${RECORD_PREFIX}${encodeURIComponent(userId)}:`
    : null;

  for (const key of Array.from(memory.keys())) {
    if (!userId || key.includes(userTag!)) {
      memory.delete(key);
    }
  }
  for (const [key, record] of Array.from(recordMemory.entries())) {
    if (!userId || record.userId === userId || (encodedUserPrefix && key.startsWith(encodedUserPrefix))) {
      recordMemory.delete(key);
    }
  }
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (
        (k.startsWith(STORAGE_PREFIX) && (!userId || k.includes(userTag!))) ||
        (k.startsWith(RECORD_PREFIX) && (!encodedUserPrefix || k.startsWith(encodedUserPrefix)))
      ) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* Ignored */
  }
}

import { ApiError, type ApiClient } from "./client";
import type { PaginatedResult } from "@/types";

interface PaginatedMetaRaw {
  page?: unknown;
  limit?: unknown;
  total?: unknown;
  totalItems?: unknown;
  totalPages?: unknown;
}

interface PaginatedEnvelope {
  items?: unknown;
  data?: unknown[] | { items?: unknown; meta?: PaginatedMetaRaw };
  meta?: PaginatedMetaRaw;
  pagination?: PaginatedMetaRaw;
}

function asEnvelope(result: unknown): PaginatedEnvelope {
  return result && typeof result === "object"
    ? (result as PaginatedEnvelope)
    : {};
}

export function parsePaginatedResponse<T>(
  result: unknown,
  normalize: (raw: never) => T,
  fallbackPage = 1,
  fallbackLimit = 50,
): PaginatedResult<T> & { raw: unknown } {
  const envelope = asEnvelope(result);
  const nestedData =
    envelope.data && !Array.isArray(envelope.data) ? envelope.data : undefined;
  const rawItems = Array.isArray(result)
    ? result
    : Array.isArray(envelope.items)
      ? envelope.items
      : Array.isArray(nestedData?.items)
        ? nestedData.items
        : Array.isArray(envelope.data)
          ? envelope.data
          : null;

  if (!Array.isArray(rawItems)) {
    throw new ApiError("Server ro'yxatni to'liq qaytarmadi", 502);
  }

  const items = rawItems.map((item) => normalize(item as never));
  const rawMeta: PaginatedMetaRaw =
    envelope.meta ?? envelope.pagination ?? nestedData?.meta ?? {};
  const page = Math.max(
    1,
    Math.trunc(Number(rawMeta?.page) || fallbackPage),
  );
  const limit = Math.min(
    100,
    Math.max(1, Math.trunc(Number(rawMeta?.limit) || fallbackLimit)),
  );
  const total = Number.isFinite(Number(rawMeta?.total ?? rawMeta?.totalItems))
    ? Number(rawMeta?.total ?? rawMeta?.totalItems)
    : items.length;
  const totalPages = Number.isFinite(Number(rawMeta?.totalPages))
    ? Math.max(0, Number(rawMeta.totalPages))
    : Math.ceil(total / limit);

  return {
    items,
    meta: { page, limit, total, totalPages },
    raw: result,
  };
}

export async function getPaginatedPage<T>(
  client: ApiClient,
  path: string,
  params: Record<string, unknown> | undefined,
  normalize: (raw: never) => T,
): Promise<PaginatedResult<T> & { raw: unknown }> {
  const safePage = Math.max(1, Math.trunc(Number(params?.page) || 1));
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(Number(params?.limit) || 50)));
  const result = await client.get<unknown>(path, {
    ...params,
    page: safePage,
    limit: safeLimit,
  });
  return parsePaginatedResponse(result, normalize, safePage, safeLimit);
}

/** Never treat the first page of a financial ledger as its complete history. */
export async function getAllPages<T extends { id: string }>(
  client: ApiClient,
  path: string,
  params: Record<string, unknown> | undefined,
  normalize: (raw: never) => T,
): Promise<T[]> {
  const limit = Math.min(
    100,
    Math.max(1, Math.trunc(Number(params?.limit) || 100)),
  );
  const rows = new Map<string, T>();
  for (let page = 1; page <= 1000; page++) {
    const result = await client.get<unknown>(path, { ...params, limit, page });
    const envelope = asEnvelope(result);
    const nestedData =
      envelope.data && !Array.isArray(envelope.data)
        ? envelope.data
        : undefined;
    const data = Array.isArray(result)
      ? result
      : Array.isArray(envelope.items)
        ? envelope.items
        : Array.isArray(nestedData?.items)
          ? nestedData.items
          : Array.isArray(envelope.data)
            ? envelope.data
            : null;
    if (!Array.isArray(data))
      throw new ApiError("Server ro'yxatni to'liq qaytarmadi", 502);
    const before = rows.size;
    for (const raw of data) {
      const row = normalize(raw as never);
      if (!row?.id || row.id === "undefined")
        throw new ApiError("Server yozuv identifikatorini qaytarmadi", 502);
      rows.set(row.id, row);
    }
    const meta: PaginatedMetaRaw =
      envelope.meta ??
      envelope.pagination ??
      nestedData?.meta ??
      (envelope as PaginatedMetaRaw);
    const total = Number(meta?.total ?? meta?.totalItems);
    const pages = Number(meta?.totalPages);
    if (Number.isFinite(total) && rows.size >= total) return [...rows.values()];
    if (Number.isFinite(pages) && page >= pages) return [...rows.values()];
    if (data.length < limit) {
      if (Number.isFinite(total) && rows.size < total)
        throw new ApiError("Server ro'yxati to'liq emas", 502);
      return [...rows.values()];
    }
    if (rows.size === before)
      throw new ApiError(
        "Server sahifalashni qo'llamayapti. Ro'yxat to'liq emas",
        502,
      );
  }
  throw new ApiError("Ro'yxatni to'liq yuklab bo'lmadi", 502);
}

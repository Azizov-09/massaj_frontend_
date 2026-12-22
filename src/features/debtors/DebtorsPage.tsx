import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "@/store";
import { api, formatApiErrorMessage } from "@/services/api";
import { formatCurrency } from "@/utils";
import { Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import type { DebtorSummary, PaginationMeta } from "@/types";

export function DebtorsPage() {
  const user = useStore((s) => s.currentUser);
  const parents = useStore((s) => s.parents);
  const children = useStore((s) => s.children);
  const accounts = useStore((s) => s.parentAccounts);
  const accountsError = useStore((s) => s.accountsError);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    items: DebtorSummary[];
    meta: PaginationMeta | null;
    error: string | null;
  } | null>(null);
  const isParent = user?.role === "PARENT";
  const parentKey = user?.parentId || user?.id;
  const requestKey = `${user?.id}:${user?.role}:${page}:${attempt}`;
  const currentResult = result?.key === requestKey ? result : null;
  const loading = !isParent && Boolean(user) && !currentResult;
  const error = isParent ? accountsError : currentResult?.error;
  const meta = currentResult?.meta;

  useEffect(() => {
    let alive = true;
    if (isParent || !user) return;
    api.finance
      .getDebtorsPage({ page, limit: 50 })
      .then((res) => {
        if (!alive) return;
        setResult({ key: requestKey, items: res.items, meta: res.meta, error: null });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setResult({
          key: requestKey,
          items: [],
          meta: null,
          error: formatApiErrorMessage(err) || "Qarzdorlar yuklanmadi. Qayta urinib ko‘ring.",
        });
      });
    return () => {
      alive = false;
    };
  }, [isParent, user, page, requestKey]);

  const storeEntries = isParent && user ? [user] : parents;
  const fallbackRows: DebtorSummary[] = storeEntries
    .filter((p) => {
      const pid = isParent ? parentKey! : p.id;
      return (
        (!isParent || pid === parentKey) &&
        (accounts[pid]?.debt || 0) > 0 &&
        `${p.fullName} ${p.phone}`.toLowerCase().includes(search.toLowerCase())
      );
    })
    .map((p) => {
      const pid = isParent ? parentKey! : p.id;
      const acct = accounts[pid];
      return {
        parentId: pid,
        debt: acct.debt,
        balance: acct.balance,
        net: acct.balance - acct.debt,
        parent: {
          id: pid,
          fullName: p.fullName,
          phone: p.phone,
        },
        children: children
          .filter((c) => c.parentId === pid)
          .map((c) => ({
            id: c.id,
            firstName: c.firstName || c.fullName,
            lastName: c.lastName || "",
            fullName: c.fullName,
          })),
      };
    })
    .sort((a, b) => b.debt - a.debt);

  const activeRows =
    !isParent
      ? (currentResult?.items ?? []).filter((d) =>
          `${d.parent.fullName} ${d.parent.phone} ${d.children.map((c) => c.fullName).join(" ")}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
      : fallbackRows;

  const missing = isParent && !accounts[parentKey!];

  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold">
        {isParent ? "Oila qarzdorligi" : "Qarzdorlar"}
      </h1>
      <p className="text-charcoal-600">
        Har bir ota-ona uchun bitta umumiy oila hisobi (farzandlar kesimida birlashtirilgan). Balansni to‘ldirish avval qarzni qoplaydi.
      </p>
      {(error || missing) && (
        <div role="alert" className="rounded-xl p-4 bg-amber-50 text-amber-900 space-y-3">
          <p>{error || "Ayrim oila hisoblari hali serverdan tasdiqlanmagan."}</p>
          {!isParent && <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Qayta urinish</Button>}
        </div>
      )}
      {loading && <p role="status" className="rounded-xl p-4 bg-white border">Qarzdorlar yuklanmoqda...</p>}
      <Input
        label="Ism yoki telefon bo‘yicha qidirish"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="space-y-3">
        {activeRows.map((d) => (
          <article
            className="p-5 bg-white border border-warm-200 rounded-xl flex flex-wrap justify-between gap-4"
            key={d.parentId}
          >
            <div>
              <h2 className="font-bold text-lg">{d.parent.fullName}</h2>
              <p>
                {d.children.map((c) => c.fullName).join(", ") ||
                  "Farzand kiritilmagan"}
              </p>
              {d.parent.phone && (
                <a
                  className="text-brand-600 inline-flex min-h-11 items-center"
                  href={`tel:${d.parent.phone}`}
                >
                  {d.parent.phone}
                </a>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-danger-main font-bold text-lg">
                {formatCurrency(d.debt)}
              </p>
              {!isParent && (
                <Link
                  className="inline-flex min-h-11 items-center font-semibold text-brand-600"
                  to={`/dashboard/super-admin/cash?tab=payments&parentId=${encodeURIComponent(d.parentId)}`}
                >
                  Balans to‘ldirish →
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
      {!isParent && meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Oldingi sahifa
          </Button>
          <span className="text-sm text-charcoal-600">
            Sahifa {meta.page} / {meta.totalPages} (jami {meta.total})
          </span>
          <Button
            variant="secondary"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
          >
            Keyingi sahifa
          </Button>
        </div>
      )}
      {!activeRows.length && !loading && !error && !missing && (
        <p className="rounded-xl p-6 bg-white border">
          {search ? "Qidiruvga mos qarzdor topilmadi." : "Qarzdorlik yo‘q."}
        </p>
      )}
    </div>
  );
}

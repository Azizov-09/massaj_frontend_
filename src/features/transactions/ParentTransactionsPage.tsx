import { useEffect, useState } from "react";
import { api, formatApiErrorMessage } from "@/services/api";
import { useStore } from "@/store";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatDateTime } from "@/utils";
import type { Transaction } from "@/types";
export function ParentTransactionsPage() {
  const user = useStore((s) => s.currentUser);
  return <ParentLedger key={user?.id} />;
}
function ParentLedger() {
  const user = useStore((s) => s.currentUser);
  const parentProfileId = user?.parentId || user?.id || "";
  const [rows, setRows] = useState<Transaction[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(user?.role === "PARENT" && Boolean(parentProfileId));
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    if (user?.role !== "PARENT" || !parentProfileId) return;
    const loadLedger = async () => {
      if (api.workflow.parentLedgerEnabled) {
        return api.workflow.getMyTransactions(parentProfileId);
      }
      const rows = await api.portal.getMyTransactions();
      if (rows.some((row) => row.parentId !== parentProfileId)) {
        throw new Error("Hisob egasi tasdiqlanmadi.");
      }
      return rows;
    };
    loadLedger()
      .then((value) => {
        if (alive) setRows(value);
      })
      .catch((e) => {
        if (alive) setError(formatApiErrorMessage(e) || "Pul harakatlari yuklanmadi");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [parentProfileId, user?.role, retry]);
  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold">Oila pul harakatlari</h1>
      <p>
        Balansga kirimlar, bajarilgan xizmatlar uchun sarflar va qaytarishlar.
      </p>
      {loading && <p role="status">Pul harakatlari yuklanmoqda…</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setLoading(true);
              setError("");
              setRows([]);
              setRetry((value) => value + 1);
            }}
          >
            Qayta urinish
          </Button>
        </div>
      )}
      {rows.map((row) => (
        <article
          key={row.id}
          className="rounded-xl p-4 bg-white border space-y-2"
        >
          <p className="font-bold">
            {row.direction === "IN" ? "+" : "−"}
            {formatCurrency(row.amount)}
          </p>
          <p>{row.description}</p>
          <p className="text-sm text-charcoal-600">
            {formatDateTime(row.date)}
          </p>
        </article>
      ))}
      {!loading && !error && !rows.length && <p>Pul harakati yo‘q.</p>}
    </div>
  );
}

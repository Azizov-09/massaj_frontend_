import {
  beginPendingOperation,
  clearPendingOperation,
  getPendingOperation,
} from "@/services/pending-operation";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useStore } from "@/store";
import { api, ApiError, formatApiErrorMessage } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/Modal";
import { formatCurrency, formatDateTime, getCenterDateString, getPaymentMethodLabel } from "@/utils";
import type { Payment, PaymentMethod } from "@/types";
export function PaymentsPage() {
  const user = useStore((s) => s.currentUser);
  const parents = useStore((s) => s.parents);
  const payments = useStore((s) => s.payments);
  const accounts = useStore((s) => s.parentAccounts);
  const fetchParentAccount = useStore((s) => s.fetchParentAccount);
  const record = useStore((s) => s.recordPayment);
  const [params] = useSearchParams();
  const canManage = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
  const [parentId, setParentId] = useState(params.get("parentId") || "");
  useEffect(() => {
    if (canManage && parentId && !accounts[parentId] && typeof fetchParentAccount === "function") {
      void fetchParentAccount(parentId);
    }
  }, [canManage, parentId, accounts, fetchParentAccount]);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const userId = user?.authUserId || user?.id || "";
  const [, setPendingRev] = useState(0);
  const pendingTopUp = userId
    ? getPendingOperation<{
        parentId: string;
        amount: number;
        method: PaymentMethod;
        note: string;
      }>(userId, "payment-topup", "active")
    : null;
  const refreshPendingTopUp = () => setPendingRev((v) => v + 1);
  const parentKey = user?.parentId || user?.id;
  const rows = payments
    .filter(
      (p) =>
        (user?.role !== "PARENT" || p.parentId === parentKey) &&
        (!methodFilter || p.method === methodFilter) &&
        (!from || getCenterDateString(p.date) >= from) &&
        (!to || getCenterDateString(p.date) <= to) &&
        `${parents.find((a) => a.id === p.parentId)?.fullName || p.parentName || ""} ${p.notes || ""} ${p.id}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const account = accounts[parentId];
  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold">
        {canManage ? "Kassa — balans to‘ldirish" : "To‘lovlarim"}
      </h1>
      {canManage && pendingTopUp && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2 text-sm text-amber-950">
          <p className="font-semibold">Tugallanmagan to‘lov urinishi mavjud</p>
          <p>
            {parents.find((p) => p.id === pendingTopUp.payload.parentId)?.fullName || "Ota-ona"} ·{" "}
            {formatCurrency(pendingTopUp.payload.amount)} ({getPaymentMethodLabel(pendingTopUp.payload.method)})
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || !api.workflow.familyTopUpEnabled}
              onClick={async () => {
                if (busy || !pendingTopUp) return;
                setBusy(true);
                setError("");
                setSuccess("");
                try {
                  const p = pendingTopUp.payload;
                  const payment = await record({
                    parentId: p.parentId,
                    amount: p.amount,
                    method: p.method,
                    notes: p.note,
                    date: new Date().toISOString(),
                    createdBy: userId,
                    idempotencyKey: pendingTopUp.idempotencyKey,
                  });
                  clearPendingOperation(userId, "payment-topup", "active");
                  refreshPendingTopUp();
                  setReceipt(payment);
                  setSuccess("To‘lov qayd qilindi va balansga qo‘shildi.");
                } catch (e) {
                  const code = e instanceof ApiError ? e.code : undefined;
                  if (code === "IDEMPOTENCY_KEY_CONFLICT" || code === "VERSION_CONFLICT") {
                    clearPendingOperation(userId, "payment-topup", "active");
                    refreshPendingTopUp();
                  }
                  setError(formatApiErrorMessage(e) || "To‘lov qayd etilmadi");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Qayta yuborish
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                clearPendingOperation(userId, "payment-topup", "active");
                refreshPendingTopUp();
              }}
            >
              Bekor qilish
            </Button>
          </div>
        </div>
      )}
      {canManage && (
        <form
          noValidate
          className="rounded-xl bg-white border border-warm-200 p-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const value = Number(amount);
            if (
              !parentId ||
              !amount.trim() ||
              !Number.isSafeInteger(value) ||
              value <= 0 ||
              value > 2_000_000_000
            ) {
              setError("Ota-onani va to‘lov summasini tekshiring.");
              return;
            }
            if (note.trim().length > 1000) {
              setError("Izoh 1000 ta belgidan oshmasligi kerak.");
              return;
            }
            const nextPayload = {
              parentId,
              amount: value,
              method,
              note,
            };
            const existing = pendingTopUp;
            const matchesExisting =
              existing &&
              JSON.stringify(existing.payload) === JSON.stringify(nextPayload);
            if (existing && !matchesExisting) {
              clearPendingOperation(userId, "payment-topup", "active");
            }
            const op =
              matchesExisting && existing
                ? existing
                : beginPendingOperation({
                    userId,
                    scope: "payment-topup",
                    operationId: "active",
                    payload: nextPayload,
                  });
            refreshPendingTopUp();
            setBusy(true);
            setError("");
            setSuccess("");
            try {
              const payment = await record({
                parentId: op.payload.parentId,
                amount: op.payload.amount,
                method: op.payload.method,
                notes: op.payload.note,
                date: new Date().toISOString(),
                createdBy: userId,
                idempotencyKey: op.idempotencyKey,
              });
              clearPendingOperation(userId, "payment-topup", "active");
              refreshPendingTopUp();
              setReceipt(payment);
              setSuccess("To‘lov qayd qilindi va balansga qo‘shildi.");
              setAmount("");
              setNote("");
            } catch (e) {
              const code = e instanceof ApiError ? e.code : undefined;
              if (code === "IDEMPOTENCY_KEY_CONFLICT") {
                clearPendingOperation(userId, "payment-topup", "active");
                refreshPendingTopUp();
              }
              setError(
                formatApiErrorMessage(e) || "To‘lov qayd etilmadi",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            Pul ota-onaning umumiy hisobiga tushadi. Avval qarz yopiladi,
            ortgani depozit bo‘ladi.
          </p>
          <label className="block text-sm font-semibold">
            Ota-ona
            <select
              required
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="block w-full min-h-11 border border-warm-200 rounded-lg p-2 mt-1"
            >
              <option value="">Ota-onani tanlang</option>
              {parents
                .filter((p) => p.status !== "ARCHIVED")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} · {p.phone}
                  </option>
                ))}
            </select>
          </label>
          {parentId && (
            <p>
              Depozit:{" "}
              {account ? formatCurrency(account.balance) : "Tasdiqlanmagan"} ·
              Qarz: {account ? formatCurrency(account.debt) : "Tasdiqlanmagan"}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Summa (so‘m)"
              type="number"
              required
              min={1}
              max={2000000000}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <label className="block text-sm font-semibold">
              To‘lov usuli
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="block w-full min-h-11 border border-warm-200 rounded-lg p-2 mt-1"
              >
                {["CASH", "CARD", "TRANSFER"].map((m) => (
                  <option value={m} key={m}>
                    {getPaymentMethodLabel(m as PaymentMethod)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Input
            label="Izoh (ixtiyoriy)"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {!api.workflow.familyTopUpEnabled && (
            <p
              role="status"
              className="rounded-lg bg-amber-50 p-3 text-amber-900"
            >
              Oila balansini to‘ldirish serverga hali ulanmagan. Yangi to‘lovni
              saqlash hozircha mavjud emas; avvalgi to‘lovlar quyida ko‘rinadi.
            </p>
          )}
          {error && (
            <p role="alert" className="text-danger-main">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="text-emerald-700">
              {success}
            </p>
          )}
          <div className="flex justify-center sm:justify-end">
            <Button
              type="submit"
              disabled={busy || !api.workflow.familyTopUpEnabled}
            >
              {busy ? "Saqlanmoqda…" : "To‘lovni saqlash"}
            </Button>
          </div>
        </form>
      )}
      <h2 className="text-xl font-bold">To‘lovlar tarixi</h2>
      <div className="flex flex-wrap gap-3">
        <Input
          label="Qidirish"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Input
          label="Boshlanish sanasi"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          label="Tugash sanasi"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
        />
        <label className="text-sm font-semibold">
          Usul
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="block min-h-11 mt-1 rounded-lg border p-2"
          >
            <option value="">Barchasi</option>
            {["CASH", "CARD", "TRANSFER"].map((m) => (
              <option value={m} key={m}>
                {getPaymentMethodLabel(m as PaymentMethod)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        {rows.length} ta to‘lov ·{" "}
        {formatCurrency(rows.reduce((sum, p) => sum + p.amount, 0))}
      </p>
      <div className="space-y-3">
        {rows.map((p) => (
          <article
            className="flex flex-wrap gap-4 justify-between rounded-xl bg-white border border-warm-200 p-4"
            key={p.id}
          >
            <div>
              <h3 className="font-bold">
                {parents.find((a) => a.id === p.parentId)?.fullName ||
                  p.parentName ||
                  (user?.role === "PARENT" ? user.fullName : "Ota-ona")}
              </h3>
              <p className="text-sm">
                {formatDateTime(p.date)} · {getPaymentMethodLabel(p.method)}
              </p>
              {p.notes && <p>{p.notes}</p>}
            </div>
            <div>
              <p className="font-bold">{formatCurrency(p.amount)}</p>
              <Button variant="ghost" onClick={() => setReceipt(p)}>
                Kvitansiya
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!rows.length && (
        <p className="p-5 bg-white border rounded-xl">To‘lov topilmadi.</p>
      )}
      <Modal
        isOpen={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="To‘lov kvitansiyasi"
      >
        {receipt && (
          <div className="space-y-3">
            <p>Raqam: {receipt.id}</p>
            <p>{formatDateTime(receipt.date)}</p>
            <p>
              {parents.find((p) => p.id === receipt.parentId)?.fullName ||
                receipt.parentName ||
                user?.fullName}
            </p>
            <p className="text-xl font-bold">
              {formatCurrency(receipt.amount)}
            </p>
            <p>{getPaymentMethodLabel(receipt.method)}</p>
            {receipt.notes && <p>{receipt.notes}</p>}
            <Button variant="secondary" onClick={() => window.print()}>
              Chop etish
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

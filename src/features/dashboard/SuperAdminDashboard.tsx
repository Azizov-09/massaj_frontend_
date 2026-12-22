import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "@/store";
import { api, formatApiErrorMessage } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { formatCurrency, getCenterDateString } from "@/utils";
import type { DashboardAnalytics } from "@/types";

export function SuperAdminDashboard() {
  const user = useStore((s) => s.currentUser);
  const children = useStore((s) => s.children);
  const parents = useStore((s) => s.parents);
  const appointments = useStore((s) => s.appointments);
  const accounts = useStore((s) => s.parentAccounts);
  const accountsError = useStore((s) => s.accountsError);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState<{ key: string; data: DashboardAnalytics | null; error: string } | null>(null);
  const queryKey = `${user?.authUserId || user?.id || ""}:${retry}`;
  const result = query?.key === queryKey ? query : null;
  const dashboard = result?.data;
  const loading = !result && Boolean(api.getToken()) && (user?.role === "SUPER_ADMIN" || user?.role === "ADMIN");

  useEffect(() => {
    let alive = true;
    const isAdmin =
      user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
    if (!isAdmin || !api.getToken()) return;
    api.analytics
      .getDashboard()
      .then((data) => {
        if (alive) setQuery({ key: queryKey, data, error: "" });
      })
      .catch((error: unknown) => {
        if (alive) setQuery({ key: queryKey, data: null, error: formatApiErrorMessage(error) || "Bosh sahifa ko‘rsatkichlari yuklanmadi. Qayta urinib ko‘ring." });
      });
    return () => {
      alive = false;
    };
  }, [user?.role, queryKey]);

  const today = dashboard?.localToday || getCenterDateString();
  const schedule = appointments
    .filter((a) => a.date === today)
    .sort((a, b) =>
      (a.startTime || "99:99").localeCompare(b.startTime || "99:99"),
    );
  const debtors = parents
    .filter((p) => (accounts[p.id]?.debt || 0) > 0)
    .sort((a, b) => accounts[b.id].debt - accounts[a.id].debt);
  const accountsReady = !accountsError && parents.every((p) => accounts[p.id]);

  const activeChildrenCount =
    dashboard?.activeChildren ??
    children.filter((c) => c.status === "ACTIVE").length;
  const todayAppointmentsCount = dashboard
    ? String(dashboard.todayAppointments)
    : api.workflow.enabled
      ? String(schedule.length)
      : "Ulanmagan";
  const unconfirmed = loading ? "Yuklanmoqda…" : "Tasdiqlanmagan";
  const todayReceiptsValue = dashboard ? formatCurrency(dashboard.todayReceipts) : unconfirmed;
  const netPerformedFeesValue = dashboard
    ? formatCurrency(dashboard.netPerformedServiceFees)
    : unconfirmed;
  const familyDebtValue = dashboard
    ? formatCurrency(dashboard.familyDebt)
    : unconfirmed;

  const stats: Array<[string, string, string?]> = [
    ["Faol bolalar", String(activeChildrenCount)],
    [
      "Bugungi qabullar",
      todayAppointmentsCount,
      dashboard
        ? `Keldi: ${dashboard.todayPresent} · Kelmadi: ${dashboard.todayAbsent} · Kutilmoqda: ${dashboard.todayPending}`
        : undefined,
    ],
    ["Bugungi tushum", todayReceiptsValue, "Kassaga qayd qilingan to‘lovlar"],
    [
      "Bajarilgan xizmat haqlari",
      netPerformedFeesValue,
      dashboard
        ? `Bugun: ${formatCurrency(dashboard.todayPerformedServiceFees)}`
        : "O‘tkazilgan seanslar qiymati",
    ],
    [
      "Oila qarzdorligi",
      familyDebtValue,
      dashboard ? `${dashboard.debtorCount} ta qarzdor oila` : undefined,
    ],
  ];

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Bosh sahifa</h1>
          <p className="text-charcoal-600">
            {today} · Bugungi ishlar, qabullar va oila hisoblari.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="rounded-xl px-4 min-h-11 inline-flex items-center bg-white border border-warm-300 font-semibold text-charcoal-800 hover:bg-warm-50"
            to="/dashboard/super-admin/clients?new=1"
          >
            + Mijoz qo‘shish
          </Link>
          <Link
            className="rounded-xl px-4 min-h-11 inline-flex items-center bg-brand-500 text-white font-semibold hover:bg-brand-600"
            to="/dashboard/super-admin/attendance?new=1"
          >
            + Qabul yaratish
          </Link>
          <Link
            className="rounded-xl px-4 min-h-11 inline-flex items-center bg-white border border-warm-300 font-semibold text-charcoal-800 hover:bg-warm-50"
            to="/dashboard/super-admin/cash?tab=payments"
          >
            + To‘lov qayd qilish
          </Link>
        </div>
      </div>
      {loading && <p role="status">Bosh sahifa ko‘rsatkichlari yuklanmoqda…</p>}
      {result?.error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950 space-y-2">
          <p>{result.error}</p>
          <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>Qayta urinish</Button>
        </div>
      )}
      {!api.workflow.enabled && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-4"
        >
          Qabul, seanslar va avtomatik hisoblash serverga hali ulanmagan. Mavjud
          bolalar, xizmatlar va to‘lovlar tarixi bilan ishlash mumkin.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        {stats.map(([label, value, hint]) => (
          <article
            key={label}
            className="rounded-xl border border-warm-200 bg-white p-5"
          >
            <p className="text-sm text-charcoal-600">{label}</p>
            <p className="text-2xl font-bold mt-2">{value}</p>
            {hint && <p className="text-xs text-charcoal-500 mt-1">{hint}</p>}
          </article>
        ))}
      </div>
      <section className="p-5 rounded-xl bg-white border border-warm-200 space-y-3">
        <h2 className="text-xl font-bold">Bugungi qabullar</h2>
        {schedule.map((a) => (
          <div
            key={a.id}
            className="flex flex-wrap justify-between gap-3 border-b border-warm-100 py-3"
          >
            <div>
              <p className="font-semibold">
                {children.find((c) => c.id === a.childId)?.fullName ||
                  a.childName}
              </p>
              <p>
                {a.serviceName || "Xizmat"} ·{" "}
                {a.startTime || "Vaqt belgilanmagan"}
              </p>
            </div>
            <Link
              className="min-h-11 flex items-center text-brand-600 font-semibold"
              to="/dashboard/super-admin/attendance"
            >
              {a.attendanceStatus === "PRESENT"
                ? "Keldi"
                : a.attendanceStatus === "ABSENT"
                  ? "Kelmadi"
                  : "Davomatni belgilash"}{" "}
              →
            </Link>
          </div>
        ))}
        {!schedule.length && (
          <p>
            {api.workflow.enabled
              ? "Bugunga qabul belgilanmagan."
              : "Qabullar serverga ulangach ko‘rinadi."}
          </p>
        )}
      </section>
      <section className="p-5 rounded-xl bg-white border border-warm-200 space-y-3">
        <div className="flex justify-between gap-3">
          <h2 className="text-xl font-bold">Qarzdor oilalar</h2>
          <Link
            className="text-brand-600 font-semibold min-h-11 flex items-center"
            to="/dashboard/super-admin/debtors"
          >
            Barchasi →
          </Link>
        </div>
        {!accountsReady && !dashboard && (
          <p role="status">Oila hisoblari hali to‘liq tasdiqlanmagan.</p>
        )}
        {debtors.slice(0, 5).map((p) => (
          <div key={p.id} className="flex flex-wrap justify-between gap-3 py-2">
            <p>{p.fullName}</p>
            <p className="font-bold text-danger-main">
              {formatCurrency(accounts[p.id].debt)}
            </p>
          </div>
        ))}
        {(accountsReady || dashboard) && !debtors.length && (
          <p>{dashboard?.debtorCount ? `${dashboard.debtorCount} ta qarzdor oila mavjud.` : "Qarzdorlik yo‘q."}</p>
        )}
      </section>
    </div>
  );
}

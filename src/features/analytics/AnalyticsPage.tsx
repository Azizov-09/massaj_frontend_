import { useEffect, useMemo, useState } from "react";
import { subDays } from "date-fns";
import { useStore } from "@/store";
import { api, formatApiErrorMessage } from "@/services/api";
import type { RevenueAnalyticsResponse, DebtAnalyticsResponse } from "@/services/api/analytics";
import { Button } from "@/components/ui/Button";
import { formatCurrency, getCenterDateString } from "@/utils";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type PeriodOption = "today" | "last7Days" | "thisMonth" | "thisYear";
const PERIOD_CONFIG: Record<PeriodOption, { label: string }> = {
  today: { label: "Bugun" },
  last7Days: { label: "7 kun" },
  thisMonth: { label: "Shu oy" },
  thisYear: { label: "Shu yil" },
};

export function getAnalyticsChartDays(period: PeriodOption, today: string): number {
  if (period === "today") return 1;
  if (period === "last7Days") return 7;
  if (period === "thisMonth") return Number(today.slice(8, 10));
  const year = Number(today.slice(0, 4));
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

interface AnalyticsQuery {
  key: string;
  error: string;
  revenue: RevenueAnalyticsResponse | null;
  debt: DebtAnalyticsResponse | null;
}

export function AnalyticsPage() {
  const user = useStore((s) => s.currentUser);
  const transactions = useStore((s) => s.transactions);
  const [period, setPeriod] = useState<PeriodOption>("thisMonth");
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState<AnalyticsQuery | null>(null);
  const queryKey = `${user?.authUserId || user?.id || ""}:${period}:${retry}`;
  const result = query?.key === queryKey ? query : null;
  const loading = !result && Boolean(api.getToken()) && (user?.role === "SUPER_ADMIN" || user?.role === "ADMIN");

  useEffect(() => {
    let alive = true;
    const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
    if (!isAdmin || !api.getToken()) return;
    Promise.all([
      api.analytics.getRevenue({ period }),
      api.analytics.getDebt({ period }),
    ])
      .then(([rev, debt]) => {
        if (!alive) return;
        setQuery({ key: queryKey, error: "", revenue: rev, debt });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setQuery({
          key: queryKey,
          error: formatApiErrorMessage(error) || "Moliyaviy tahlil yuklanmadi. Qayta urinib ko‘ring.",
          revenue: null,
          debt: null,
        });
      });
    return () => {
      alive = false;
    };
  }, [period, user?.role, queryKey, retry]);

  const today = getCenterDateString();
  const chartDays = getAnalyticsChartDays(period, today);
  const data = useMemo(
    () =>
      Array.from({ length: chartDays }, (_, index) => {
        const date = getCenterDateString(
          subDays(new Date(`${today}T12:00:00+05:00`), chartDays - 1 - index),
        );
        const rows = transactions.filter(
          (t) => getCenterDateString(t.date) === date,
        );
        return {
          date,
          Tushum: rows
            .filter((t) => t.type === "PAYMENT" && t.direction === "IN")
            .reduce((sum, t) => sum + t.amount, 0),
          "Xizmat haqi": rows
            .filter((t) => t.type === "SESSION_CHARGE")
            .reduce(
              (sum, t) => sum + (t.direction === "OUT" ? t.amount : -t.amount),
              0,
            ),
        };
      }),
    [transactions, chartDays, today],
  );
  const financialValue = (value: number | undefined) =>
    loading
      ? "Yuklanmoqda…"
      : value === undefined
        ? "Tasdiqlanmagan"
        : formatCurrency(value);

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-5">
      <h1 className="text-2xl font-bold">Moliyaviy tahlil</h1>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PERIOD_CONFIG) as PeriodOption[]).map((value) => (
          <Button
            key={value}
            variant={period === value ? "primary" : "secondary"}
            onClick={() => setPeriod(value)}
          >
            {PERIOD_CONFIG[value].label}
          </Button>
        ))}
      </div>
      {loading && <p role="status">Moliyaviy tahlil yuklanmoqda…</p>}
      {result?.error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950 space-y-2">
          <p>{result.error}</p>
          <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>
            Qayta urinish
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        {[
          ["Kassa tushumi", financialValue(result?.revenue?.cashReceipts)],
          ["Bajarilgan xizmatlar haqi (sof)", financialValue(result?.revenue?.netPerformedServiceFees)],
          ["Joriy oila qarzlari", financialValue(result?.debt?.familyDebt)],
        ].map(([label, value]) => (
          <article key={label} className="bg-white border rounded-xl p-5">
            <p>{label}</p>
            <p className="text-xl font-bold mt-2">{value}</p>
          </article>
        ))}
      </div>
      <p className="text-sm text-charcoal-600">
        Xizmat haqi oila hisobidagi sarfdir. U markazning tashqi xarajati
        sifatida hisoblanmaydi.
      </p>
      <section
        className="bg-white border rounded-xl p-4 space-y-3"
        aria-label="Tushum va xizmatlar haqi grafigi"
      >
        <h2 className="text-xl font-bold">Kunlar bo‘yicha</h2>
        <p className="text-sm text-charcoal-600">
          Grafik serverdan yuklangan pul harakatlari asosida. Yakuniy summalar server hisobotidan olinadi.
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Area
                dataKey="Tushum"
                stroke="#4a8063"
                fill="#4a8063"
                fillOpacity={0.15}
              />
              <Area
                dataKey="Xizmat haqi"
                stroke="#f97316"
                fill="#f97316"
                fillOpacity={0.12}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

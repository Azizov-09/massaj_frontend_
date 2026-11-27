import { useEffect, useMemo, useState } from "react";
import { subDays } from "date-fns";
import { useStore } from "@/store";
import { api } from "@/services/api";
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
const PERIOD_CONFIG: Record<
  PeriodOption,
  { label: string; chartDays: number }
> = {
  today: { label: "Bugun", chartDays: 1 },
  last7Days: { label: "7 kun", chartDays: 7 },
  thisMonth: { label: "Shu oy", chartDays: 30 },
  thisYear: { label: "Shu yil", chartDays: 90 },
};

export function AnalyticsPage() {
  const user = useStore((s) => s.currentUser);
  const transactions = useStore((s) => s.transactions);
  const accounts = useStore((s) => s.parentAccounts);
  const parents = useStore((s) => s.parents);
  const accountsError = useStore((s) => s.accountsError);
  const [period, setPeriod] = useState<PeriodOption>("thisMonth");
  const [serverRevenue, setServerRevenue] = useState<{
    cashReceipts: number;
    netPerformedServiceFees: number;
  } | null>(null);
  const [serverDebt, setServerDebt] = useState<{ familyDebt: number } | null>(
    null,
  );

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
        setServerRevenue(rev);
        setServerDebt(debt);
      })
      .catch(() => {
        /* Fallback smoothly to confirmed store aggregates if unavailable */
      });
    return () => {
      alive = false;
    };
  }, [period, user?.role]);

  const chartDays = PERIOD_CONFIG[period].chartDays;
  const data = useMemo(
    () =>
      Array.from({ length: chartDays }, (_, index) => {
        const date = getCenterDateString(
          subDays(new Date(), chartDays - 1 - index),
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
    [transactions, chartDays],
  );
  const complete = !accountsError && parents.every((p) => accounts[p.id]);
  const cashReceiptsValue =
    serverRevenue?.cashReceipts ??
    data.reduce((sum, d) => sum + d.Tushum, 0);
  const netPerformedValue =
    serverRevenue?.netPerformedServiceFees ??
    data.reduce((sum, d) => sum + d["Xizmat haqi"], 0);
  const familyDebtValue = serverDebt
    ? formatCurrency(serverDebt.familyDebt)
    : complete
      ? formatCurrency(
          Object.values(accounts).reduce((sum, a) => sum + a.debt, 0),
        )
      : "Tasdiqlanmagan";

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
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          ["Kassa tushumi", formatCurrency(cashReceiptsValue)],
          ["Bajarilgan xizmatlar haqi (sof)", formatCurrency(netPerformedValue)],
          ["Joriy oila qarzlari", familyDebtValue],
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

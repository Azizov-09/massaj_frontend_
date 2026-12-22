import { Link } from "react-router-dom";
import { useStore } from "@/store";
import { formatCurrency } from "@/utils";
import { WorkspaceTabs } from "@/components/ui/WorkspaceTabs";
import { PaymentsPage } from "./PaymentsPage";
import { DebtorsPage } from "@/features/debtors/DebtorsPage";
import { TransactionsPage } from "@/features/transactions/TransactionsPage";

function FamilyBalancesTab() {
  const parents = useStore((s) => s.parents);
  const children = useStore((s) => s.children);
  const accounts = useStore((s) => s.parentAccounts);
  const accountsError = useStore((s) => s.accountsError);

  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Oilalar balansi</h1>
        <p className="text-charcoal-600 text-sm">
          Har bir oilaning umumiy depoziti va qarzdorligi.
        </p>
      </div>
      {accountsError && (
        <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
          {accountsError}
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {parents
          .filter((p) => p.status !== "ARCHIVED")
          .map((p) => {
            const acct = accounts[p.id];
            const kids = children.filter((c) => c.parentId === p.id);
            return (
              <article key={p.id} className="rounded-xl bg-white border border-warm-200 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-charcoal-900">{p.fullName}</h2>
                    <p className="text-xs text-charcoal-500">
                      {p.phone} · {kids.length} nafar farzand
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/super-admin/cash?tab=payments&parentId=${encodeURIComponent(p.id)}`}
                    className="text-xs font-semibold text-brand-600 hover:underline min-h-11 inline-flex items-center"
                  >
                    To‘ldirish →
                  </Link>
                </div>
                <div className="flex flex-col gap-1 border-t border-warm-100 pt-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <span className="text-emerald-700 font-semibold">
                    Depozit: {acct ? formatCurrency(acct.balance) : "Tasdiqlanmagan"}
                  </span>
                  <span className="text-rose-600 font-semibold">
                    Qarz: {acct ? formatCurrency(acct.debt) : "Tasdiqlanmagan"}
                  </span>
                </div>
              </article>
            );
          })}
      </div>
      {!parents.some((p) => p.status !== "ARCHIVED") && (
        <p className="p-6 rounded-xl bg-white border text-charcoal-600">
          Faol ota-ona hisoblari mavjud emas.
        </p>
      )}
    </div>
  );
}

export function CashPage() {
  return (
    <WorkspaceTabs
      tabs={[
        {
          id: "payments",
          label: "To‘lovlar",
          content: <PaymentsPage />,
        },
        {
          id: "balances",
          label: "Balanslar",
          content: <FamilyBalancesTab />,
        },
        {
          id: "debtors",
          label: "Qarzdorlar",
          content: <DebtorsPage />,
        },
        {
          id: "transactions",
          label: "Pul harakatlari",
          content: <TransactionsPage />,
        },
      ]}
    />
  );
}

import { WorkspaceTabs } from "@/components/ui/WorkspaceTabs";
import { BalancePage } from "./BalancePage";
import { PaymentsPage } from "@/features/payments/PaymentsPage";
import { ParentTransactionsPage } from "@/features/transactions/ParentTransactionsPage";
import { DebtorsPage } from "@/features/debtors/DebtorsPage";

export function ParentFinancePage() {
  return (
    <WorkspaceTabs
      tabs={[
        {
          id: "balance",
          label: "Balans",
          content: <BalancePage />,
        },
        {
          id: "payments",
          label: "To‘lovlar",
          content: <PaymentsPage />,
        },
        {
          id: "transactions",
          label: "Pul harakatlari",
          content: <ParentTransactionsPage />,
        },
        {
          id: "debt",
          label: "Qarzdorlik",
          content: <DebtorsPage />,
        },
      ]}
    />
  );
}

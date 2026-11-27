import { WorkspaceTabs } from "@/components/ui/WorkspaceTabs";
import { ChildrenPage } from "@/features/children/ChildrenPage";
import { ParentsPage } from "./ParentsPage";

export function ClientsWorkspacePage() {
  return (
    <WorkspaceTabs
      tabs={[
        {
          id: "children",
          label: "Bolalar",
          content: <ChildrenPage />,
        },
        {
          id: "parents",
          label: "Ota-onalar",
          content: <ParentsPage />,
        },
      ]}
    />
  );
}

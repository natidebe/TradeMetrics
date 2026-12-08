import { Suspense } from "react";
import { DashboardView } from "@/components/views/DashboardView";
import { Loading } from "@/components/PageHeader";
export const metadata = { title: "Dashboard" };
export default function Dashboard() {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardView />
    </Suspense>
  );
}

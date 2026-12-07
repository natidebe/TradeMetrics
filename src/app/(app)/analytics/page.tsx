import { Suspense } from "react";
import { AnalyticsView } from "@/components/views/AnalyticsView";
import { Loading } from "@/components/PageHeader";
export default function Analytics() {
  return (
    <Suspense fallback={<Loading />}>
      <AnalyticsView />
    </Suspense>
  );
}

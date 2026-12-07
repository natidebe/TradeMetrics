import { Suspense } from "react";
import { TradesView } from "@/components/views/TradesView";
import { Loading } from "@/components/PageHeader";
export default function Trades() {
  return (
    <Suspense fallback={<Loading />}>
      <TradesView />
    </Suspense>
  );
}

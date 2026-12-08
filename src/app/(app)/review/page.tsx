import { Suspense } from "react";
import { ReviewView } from "@/components/views/ReviewView";
import { Loading } from "@/components/PageHeader";
export default function Review() {
  return (
    <Suspense fallback={<Loading />}>
      <ReviewView />
    </Suspense>
  );
}

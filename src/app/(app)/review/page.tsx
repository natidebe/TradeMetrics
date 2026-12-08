import { Suspense } from "react";
import { ReviewView } from "@/components/views/ReviewView";
import { Loading } from "@/components/PageHeader";
export const metadata = { title: "Review" };
export default function Review() {
  return (
    <Suspense fallback={<Loading />}>
      <ReviewView />
    </Suspense>
  );
}

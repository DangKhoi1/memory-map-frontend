import { Suspense } from "react";
import { TripSummaryView } from "@/components/trips/TripSummaryView";

async function TripSummaryContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TripSummaryView tripId={id} />;
}

export default function TripSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
          Đang tải trang Tổng kết…
        </div>
      }
    >
      <TripSummaryContent params={params} />
    </Suspense>
  );
}

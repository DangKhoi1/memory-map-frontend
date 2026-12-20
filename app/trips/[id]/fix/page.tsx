import { Suspense } from "react";
import { TripFixView } from "@/components/trips/TripFixView";

async function TripFixContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TripFixView tripId={id} />;
}

export default function TripFixPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
          Đang mở trang gắn vị trí…
        </div>
      }
    >
      <TripFixContent params={params} />
    </Suspense>
  );
}

import { Suspense } from "react";
import { MemoryWorkspace } from "@/components/trips/MemoryWorkspace";

async function TripDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MemoryWorkspace tripId={id} />;
}

export default function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
          Đang mở hành trình…
        </div>
      }
    >
      <TripDetailContent params={params} />
    </Suspense>
  );
}

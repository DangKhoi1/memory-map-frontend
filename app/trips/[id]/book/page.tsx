import { Suspense } from "react";
import { MemoryBookView } from "@/components/trips/MemoryBookView";

async function TripBookContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MemoryBookView tripId={id} />;
}

export default function TripBookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
          Đang tải Sách ký ức…
        </div>
      }
    >
      <TripBookContent params={params} />
    </Suspense>
  );
}

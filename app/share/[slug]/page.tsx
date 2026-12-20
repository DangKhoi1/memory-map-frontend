import { Suspense } from "react";
import { SharedTripView } from "@/components/trips/SharedTripView";

async function SharedTripContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SharedTripView slug={slug} />;
}

export default function SharedTripPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
          Đang mở hành trình chia sẻ…
        </div>
      }
    >
      <SharedTripContent params={params} />
    </Suspense>
  );
}

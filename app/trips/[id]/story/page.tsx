import { Suspense } from "react";
import { TripStoryView } from "@/components/story/TripStoryView";

async function TripStoryContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TripStoryView tripId={id} />;
}

export default function TripStoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#0b0f17] text-sm text-slate-400">
          Đang mở chế độ Kể chuyện…
        </div>
      }
    >
      <TripStoryContent params={params} />
    </Suspense>
  );
}

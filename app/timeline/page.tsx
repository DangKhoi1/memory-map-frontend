import { AppShell } from "@/components/layout/AppShell";
import { MemoryTimelineView } from "@/components/memory/MemoryTimelineView";

export default function TimelinePage() {
  return (
    <AppShell>
      <MemoryTimelineView />
    </AppShell>
  );
}

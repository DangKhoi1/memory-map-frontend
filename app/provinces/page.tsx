import { AppShell } from "@/components/layout/AppShell";
import { VietnamMapView } from "@/components/map/VietnamMapView";

export default function ProvincesPage() {
  return (
    <AppShell fullHeight>
      <VietnamMapView />
    </AppShell>
  );
}

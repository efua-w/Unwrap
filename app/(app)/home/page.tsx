import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { HomeContent } from "@/features/home/components/HomeContent";
import { HomeLoading } from "@/features/home/components/HomeLoading";
import { requireProfile } from "@/lib/auth/session";
import { readViewerTimeZone } from "@/lib/dates/viewer-time-zone";

// S07 Home (GC-006). Boards: HomeState-Mobile-/Desktop- first, populated, empty, success, error, offline, loading.
// WHY one `now`: the date line and the greeting must agree, and the server's answer is the only one (see greetingFor).
export default async function HomePage() {
  const profile = await requireProfile("/home");
  const timeZone = await readViewerTimeZone();
  const now = new Date();

  return (
    <AppShell profile={{ name: profile.displayName }}>
      <Suspense fallback={<HomeLoading now={now} timeZone={timeZone} name={profile.displayName} />}>
        <HomeContent viewerId={profile.id} viewerName={profile.displayName} now={now} timeZone={timeZone} />
      </Suspense>
    </AppShell>
  );
}

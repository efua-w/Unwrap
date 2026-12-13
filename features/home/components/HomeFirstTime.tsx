import { Plus } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/Button";
import { HowItWorks } from "@/features/onboarding/HowItWorks";

// S07 Home, first-time state (GC-006). Boards: HomeState-Mobile-first, HomeState-Desktop-first.
// WHY the markup is moved here unchanged from app/(app)/home/page.tsx (GC-006 AC-17): the first-time state must render exactly as it did
// when it was Home's only state, and an e2e and a screenshot cover it.
export function HomeFirstTime({ today, name }: { today: string; name: string }) {
  return (
    <div className="flex flex-col gap-32 md:gap-40">
      <div className="flex flex-col gap-4">
        <span className="text-body-xs-semibold text-text-muted">{today}</span>
        <h1 className="text-heading-1">Welcome, {name}.</h1>
      </div>
      <div className="flex flex-col gap-24 md:max-w-dialog">
        <HowItWorks headingId="how">
          {/* WHY: both links go to routes later slices build (plan §3); owner decision 2026-11-04 keeps them. */}
          <Button href="/exchanges/new" icon={Plus} fullWidth>
            Start an exchange
          </Button>
          <Button variant="text" href="/wishlists" fullWidth>
            Make a wishlist
          </Button>
        </HowItWorks>
        <p className="text-body-sm-regular text-text-muted">
          Got an invite? Open the link you were sent and you&apos;ll land in that exchange.
        </p>
      </div>
    </div>
  );
}

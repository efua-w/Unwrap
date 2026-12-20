"use client";

import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useNetworkStatus } from "@/components/layout/NetworkStatusProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ListRow } from "@/components/ui/ListRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { SkeletonRegion } from "@/components/ui/SkeletonRegion";
import { CHANGED_COPY } from "@/features/exchanges/repair-copy";
import { DetailRows } from "@/features/joining/components/DetailRows";
import { InviteFrame } from "@/features/joining/components/InviteFrame";
import { formatNaira } from "@/lib/money/naira";
import { loadRecipient, revealRecipient } from "../actions";
import { DRAW_COPY } from "../copy";
import { recipientFirst } from "../format";
import { clearHidden, deviceStore, setHidden } from "../storage";
import type { Recipient } from "../types";
import { useDeviceHidden } from "../use-device-hidden";
import { PersonSizer, REVEAL_CARD, RevealedPerson, Ribbons } from "./RevealCardParts";
import { RevealMotion } from "./RevealMotion";

type Props = {
  exchangeId: string;
  exchangeName: string;
  assignmentId: string;
  /** From the database: the giver has tapped Reveal at least once, on any device. Never the name. */
  revealedBefore: boolean;
  /** "₦15,000 to ₦25,000", ready to print. Null for a no-budget exchange: the row is left out. */
  spend: string | null;
  giftDay: string;
  zoneLine: string;
  closeHref: string;
  /** From the database: the giver's person changed and they have not revealed the new one (GC-014, GC-017). Never who. */
  personChanged?: boolean;
  /** Initials of everyone else taking part, for the circle in the reveal motion. Never names or addresses; the viewer is left out. */
  circle: string[];
};

// GC-014 Reveal (S15; boards Exchange-Reveal-before, -opening, -revealed, -empty, -error, -offline). WHY a client component
// fed by Server Actions: the recipient's name must never be in the page's server-rendered HTML (AC-12), so the server
// sends this component everything except the person, and the person arrives only after the giver taps (or, for a giver who
// revealed before and has not hidden it on this device, as soon as the page mounts). WHY "Hide again" is per device and in
// localStorage keyed by the assignment id: it is a courtesy against shoulder-surfing, not access control (the database
// still answers the giver). Slice 11 (GC-015): "View their wishlist" opens the recipient's list, and each Most wanted row opens that
// item's sheet there.
export function RevealFlow({ exchangeId, exchangeName, assignmentId, revealedBefore, spend, giftDay, zoneLine, closeHref, personChanged = false, circle }: Props) {
  const copy = DRAW_COPY;
  const router = useRouter();
  const { online, reportNetworkError } = useNetworkStatus();
  const device = useDeviceHidden(assignmentId);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  // The motion (GC-014, D1-D7): `opening` runs from the tap to the end of the motion (or to the error), `animate` is false under
  // reduced motion, `pending` holds the person while the motion plays so the screen does not swap early, `crossfade` is the zoom.
  const [animate, setAnimate] = useState(false);
  const [pending, setPending] = useState<Recipient | null>(null);
  const [crossfade, setCrossfade] = useState(false);
  const [fadeIn, setFadeIn] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // WHY auto-load: a giver who revealed before, on any device, and has not hidden it here sees the person straight away.
  const autoLoad = revealedBefore && device === "shown" && recipient === null && !failed && !opening;
  // The screen follows from the facts, so there is no state machine to drift.
  const screen: "loading" | "revealed" | "check" =
    recipient !== null && device !== "hidden"
      ? "revealed"
      : revealedBefore && (device === "pending" || autoLoad)
        ? "loading"
        : "check";

  function toLogin() {
    router.replace(`/login?next=${encodeURIComponent(`/exchanges/${exchangeId}/reveal`)}`);
  }

  useEffect(() => {
    if (!autoLoad) return;
    let cancelled = false;
    loadRecipient(exchangeId)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setRecipient(result.recipient);
        else if (result.reason === "signed-out") toLogin();
        else setFailed(true);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        reportNetworkError();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad, exchangeId]);

  // WHY: Hide again in another tab flips the device flag to hidden here without hideAgain running, and the name must not
  // stay in this page's state (same as hideAgain, review R1-10).
  // WHY in render and not an effect: React re-renders at once with the state dropped, so the name is never painted hidden.
  // WHY pending and the motion state too: a name held for the motion must not play on (RevealMotion unmounts and its frame loop is
  // cancelled). The tap path is unaffected: clearHidden runs before setPending, so the device flag is "shown" by then.
  if (device === "hidden" && (recipient !== null || pending !== null)) {
    setRecipient(null);
    setPending(null);
    setOpening(false);
    setAnimate(false);
    setCrossfade(false);
  }

  // WHY: moving to the revealed or check screen replaces the heading, so focus goes to the new one (screen readers and keyboards).
  useEffect(() => {
    if (screen !== "loading") headingRef.current?.focus();
  }, [screen]);

  async function reveal() {
    if (opening || !online) return;
    // WHY read at the tap: the setting can change between visits, and the motion is committed to for the whole tap (D5).
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFailed(false);
    setCrossfade(false);
    setPending(null);
    // WHY: only a reduced-motion reveal fades in (D5); a full-motion one is already on screen when the plain card takes over.
    setFadeIn(reduce);
    setAnimate(!reduce);
    setOpening(true);
    try {
      const result = await revealRecipient(exchangeId);
      if (result.ok) {
        clearHidden(deviceStore(), assignmentId);
        if (reduce) {
          setRecipient(result.recipient);
          setOpening(false);
        } else {
          // D7: the motion's draw part starts once this is set.
          setPending(result.recipient);
        }
        return;
      }
      setOpening(false);
      if (result.reason === "signed-out") return toLogin();
      setFailed(true);
    } catch {
      setOpening(false);
      setFailed(true);
      reportNetworkError();
    }
  }

  // The end of the motion: the plain Revealed screen takes over, and focus follows (the screen effect above).
  function motionDone() {
    if (pending) setRecipient(pending);
    setPending(null);
    setOpening(false);
    setAnimate(false);
  }

  function hideAgain() {
    setHidden(deviceStore(), assignmentId);
    // WHY dropped from state: the name is not kept in the page once the giver hides it.
    setRecipient(null);
    setFailed(false);
    setFadeIn(false);
  }

  const close = { href: closeHref, label: copy.closeLabel };

  if (screen === "loading") {
    return (
      <InviteFrame close={close}>
        <h1 className="sr-only">{copy.loadingRecipient}</h1>
        <SkeletonRegion>
          <Skeleton shape="block" />
          <Skeleton shape="line" text="lg" className="w-2/3" />
          <Skeleton shape="row" />
        </SkeletonRegion>
      </InviteFrame>
    );
  }

  const revealedFooter = (
    <>
      <Button fullWidth href={`/exchanges/${exchangeId}/recipient`}>
        {copy.viewList}
      </Button>
      <Button variant="text" fullWidth onClick={hideAgain}>
        {copy.hideAgain}
      </Button>
    </>
  );

  function revealedBelow(person: Recipient) {
    const first = recipientFirst(person);
    return (
      <>
        <DetailRows
          rows={[
            ...(spend !== null ? [{ label: copy.spend, value: spend }] : []),
            { label: copy.giftsLabel, value: giftDay },
          ]}
          zoneLine={zoneLine}
        />
        {person.listState === "none" ? (
          <p className="text-body-base-regular text-text-secondary">{copy.noList(first)}</p>
        ) : person.listState === "empty" ? (
          <section aria-labelledby="mw-heading" className="flex flex-col gap-4">
            <h2 id="mw-heading" className="text-heading-4">
              {copy.mostWanted}
            </h2>
            <p className="text-body-base-regular text-text-secondary">{copy.mostWantedEmpty(first)}</p>
          </section>
        ) : person.mostWanted.length > 0 ? (
          <section aria-labelledby="mw-heading" className="flex flex-col gap-4">
            <h2 id="mw-heading" className="text-heading-4">
              {copy.mostWanted}
            </h2>
            <ul>
              {person.mostWanted.map((item, i) => (
                <ListRow
                  key={item.ref}
                  title={item.name}
                  sub={copy.mostWantedSub(item.priceKobo === null ? null : formatNaira(item.priceKobo))}
                  href={`/exchanges/${exchangeId}/recipient?item=${item.ref}`}
                  meta={<Icon icon={CaretRight} className="text-text-muted" />}
                  divider={i > 0}
                />
              ))}
            </ul>
          </section>
        ) : null}
        <p className="text-body-sm-regular text-text-muted">{copy.onlyYou(first)}</p>
      </>
    );
  }

  // WHY (board Exchange-Reveal-changed-m): a changed person is named only as "changed", and the line never says who they had.
  const checkText = (
    <>
      <span className="break-words text-body-sm-semibold text-text-brand-inverse">
        {personChanged ? CHANGED_COPY.revealBanner(exchangeName) : exchangeName}
      </span>
      <span className="font-heading text-heading-3 text-text-inverse">{personChanged ? CHANGED_COPY.revealWaiting : copy.waiting}</span>
    </>
  );

  if (screen === "revealed" && recipient) {
    // WHY the card holds the person (boards Exchange-Reveal-revealed-m/-d, -empty-m): the same layout follows the motion and a
    // returning giver's auto-load, which has no motion. WHY the invisible check text in the same grid cell: it keeps the card the
    // height it had during the motion, so nothing jumps at the handover.
    return (
      <div className={fadeIn ? "reveal-fade-in" : undefined}>
        <InviteFrame close={close} footer={revealedFooter}>
          <div className={`${REVEAL_CARD} grid`}>
            <div aria-hidden="true" className="invisible col-start-1 row-start-1 flex flex-col gap-8 self-end">
              {checkText}
            </div>
            <div className="col-start-1 row-start-1 self-end">
              <RevealedPerson name={recipient.displayName} headingRef={headingRef} />
            </div>
          </div>
          {revealedBelow(recipient)}
        </InviteFrame>
      </div>
    );
  }

  const motionOn = opening && animate;
  const checkBelow = (
    <>
      <div className="flex flex-col gap-8">
        <h1 ref={headingRef} tabIndex={-1} className="text-heading-2 focus:outline-none">
          {copy.checkTitle}
        </h1>
        <p className="text-body-base-regular text-text-secondary">{copy.checkBody}</p>
      </div>
      <Alert variant="privacy">{copy.checkPrivacy}</Alert>
      {failed ? <Alert variant="error">{copy.revealError}</Alert> : null}
      {!online ? <p className="text-body-base-regular text-text-secondary">{copy.revealOffline}</p> : null}
    </>
  );
  const checkFooter = (
    <>
      <Button variant="brand" fullWidth busy={opening && !animate} disabled={!online || opening} onClick={reveal}>
        {copy.reveal}
      </Button>
      <Button variant="text" fullWidth href={closeHref} disabled={opening}>
        {copy.notNowReveal}
      </Button>
    </>
  );
  // D3: the motion covers the card; the page below stays, with the buttons disabled, and cross-fades to the Revealed details at
  // the zoom. Both layers share one grid cell so the page does not jump. WHY the Revealed layer is inert: it is only a picture
  // until the motion ends, and "Hide again" must not run while it plays.
  const layer = "col-start-1 row-start-1 transition-opacity duration-400";

  return (
    <InviteFrame
      close={close}
      footer={
        motionOn ? (
          <div className="grid">
            <div className={`${layer} flex flex-col gap-8 ${crossfade ? "opacity-0" : "opacity-100"}`} aria-hidden={crossfade || undefined}>
              {checkFooter}
            </div>
            {pending ? (
              <div inert aria-hidden="true" className={`${layer} flex flex-col gap-8 ${crossfade ? "opacity-100" : "opacity-0"}`}>
                {revealedFooter}
              </div>
            ) : null}
          </div>
        ) : (
          checkFooter
        )
      }
    >
      {/* D6: one polite announcement for the whole motion; nothing visible swaps. */}
      <span role="status" className="sr-only">
        {opening ? copy.untying : ""}
      </span>
      {motionOn ? (
        <RevealMotion
          checkText={checkText}
          name={pending?.displayName ?? null}
          others={circle}
          onZoom={() => setCrossfade(true)}
          onDone={motionDone}
        />
      ) : (
        <div className={`${REVEAL_CARD} grid`}>
          <Ribbons />
          <div className="relative col-start-1 row-start-1 flex flex-col gap-8 self-end">{checkText}</div>
          <PersonSizer />
        </div>
      )}
      {motionOn ? (
        <div className="grid">
          <div className={`${layer} flex flex-col gap-32 ${crossfade ? "opacity-0" : "opacity-100"}`} aria-hidden={crossfade || undefined}>
            {checkBelow}
          </div>
          {pending ? (
            <div inert aria-hidden="true" className={`${layer} flex flex-col gap-32 ${crossfade ? "opacity-100" : "opacity-0"}`}>
              {revealedBelow(pending)}
            </div>
          ) : null}
        </div>
      ) : (
        checkBelow
      )}
    </InviteFrame>
  );
}

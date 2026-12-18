import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

// Privacy policy page. Public, no auth required. Board: Entry-Privacy-default-m.
export const metadata = { title: "Privacy policy — Unwrap" };

const SHORT_VERSION = [
  "We only ask for your first name and email. No passwords, no unnecessary data.",
  "Nobody, not even the organiser, can see who you're matched with. That stays private.",
  "We never sell your personal information.",
  "Optional cookies are off until you say yes, and you can change your choice by clearing your browser data.",
  "You can ask us to see, export, or delete your data whenever you want.",
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header variant="back" back={{ label: "Go back", href: "/" }} />
      {/* WHY desktop header: Header variant="back" is md:hidden; desktop needs a home link. */}
      <header className="hidden min-h-48 items-center px-40 pt-32 md:flex">
        <Link href="/" className="rounded focus-ring">
          <Wordmark height={38} />
        </Link>
      </header>
      <main className="flex-1 overflow-y-auto px-20 pb-32 pt-16 md:mx-auto md:max-w-dialog md:px-0">
        <div className="flex flex-col gap-32">
          <div className="flex flex-col gap-8">
            <h1 className="text-heading-1">Privacy policy</h1>
            <p className="text-body-sm-regular text-text-muted">Last updated 9 December 2026</p>
          </div>

          <section aria-labelledby="privacy-short" className="flex flex-col gap-20 rounded-2xl bg-surface-subtle p-24">
            <h2 id="privacy-short" className="font-heading text-heading-4">
              The short version
            </h2>
            <ul className="flex flex-col gap-8">
              {SHORT_VERSION.map((item) => (
                <li key={item} className="flex items-start gap-8 text-body-sm-regular text-text-secondary">
                  <Icon icon={Check} size="sm" className="mt-2 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <div className="flex flex-col gap-24">
            <section aria-labelledby="p1">
              <h2 id="p1" className="mb-8 font-heading text-heading-4">
                1. Who this policy covers
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                This policy applies to everyone who uses Unwrap, whether you&rsquo;re organising a gift exchange, joining
                one, or just browsing unwrap.ink before signing up. It explains what we collect, why, and the
                choices you have.
              </p>
            </section>

            <section aria-labelledby="p2">
              <h2 id="p2" className="mb-8 font-heading text-heading-4">
                2. The data we collect
              </h2>
              <ul className="flex flex-col gap-8 text-body-base-regular text-text-secondary">
                <li>
                  <strong>Account details:</strong> your first name and email address, provided when you sign up.
                </li>
                <li>
                  <strong>Exchange activity:</strong> the exchanges you create or join, your role in them, who you
                  invite, and your draw match. Your match is encrypted and only ever shown to you.
                </li>
                <li>
                  <strong>Wishlist content:</strong> the items, links and notes you add to your own wishlist.
                </li>
                <li>
                  <strong>Messages we send:</strong> sign-in codes, draw notifications, reminders and other service
                  emails.
                </li>
                <li>
                  <strong>Technical data:</strong> IP address, device and browser type, and pages visited. Anything
                  beyond keeping you signed in is collected only with your cookie consent.
                </li>
              </ul>
            </section>

            <section aria-labelledby="p3">
              <h2 id="p3" className="mb-8 font-heading text-heading-4">
                3. How we use it
              </h2>
              <ul className="flex flex-col gap-8 text-body-base-regular text-text-secondary">
                <li>
                  <strong>To run the service:</strong> creating accounts, drawing names, and keeping wishlists and
                  exchanges in sync. This is necessary to provide what you signed up for.
                </li>
                <li>
                  <strong>To keep you informed:</strong> sign-in codes, draw day reminders, and nudges from
                  organisers.
                </li>
                <li>
                  <strong>To keep Unwrap secure and working well:</strong> detecting abuse, fixing bugs, and
                  understanding aggregate usage, which relies on our legitimate interest and, for optional analytics
                  cookies, your consent.
                </li>
                <li>
                  <strong>To meet legal obligations,</strong> such as responding to a valid legal request.
                </li>
              </ul>
            </section>

            <section aria-labelledby="p4">
              <h2 id="p4" className="mb-8 font-heading text-heading-4">
                4. Who sees your information
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                Other people in your exchange see your name, your wishlist, and, once revealed, who they are buying
                for. They never see who you got. We share data with service providers who help us run Unwrap, such as
                our email delivery and hosting providers, under contracts that limit them to only what we ask them to
                do. We do not sell your personal information, and we do not share it with advertisers.
              </p>
            </section>

            <section aria-labelledby="p5">
              <h2 id="p5" className="mb-8 font-heading text-heading-4">
                5. International transfers
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                Unwrap and the providers we use may process data in countries other than your own. Where that crosses
                into a country without an equivalent standard of protection, we put appropriate safeguards in place,
                such as standard contractual clauses.
              </p>
            </section>

            <section aria-labelledby="p6">
              <h2 id="p6" className="mb-8 font-heading text-heading-4">
                6. How long we keep it
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                We keep your account and exchange data for as long as your account is active. If you delete your
                account, we remove your personal data within 30 days, except where we&rsquo;re required to keep records for
                longer, such as for fraud prevention or legal compliance.
              </p>
            </section>

            <section aria-labelledby="p7">
              <h2 id="p7" className="mb-8 font-heading text-heading-4">
                7. Your rights
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                Depending on where you live, you may have the right to access, correct, export or delete your personal
                data, to object to or restrict certain processing, and to withdraw consent for optional cookies at any
                time. If you&rsquo;re in the European Economic Area or UK, these rights come from the GDPR, and you can also
                complain to your local data protection authority. If you&rsquo;re a California resident, the CCPA gives you
                similar rights, including the right to know what we collect and to ask us to delete it; we do not sell
                or share personal information as those terms are defined under the CCPA. To exercise any of these
                rights, contact us at privacy@unwrap.ink. We will respond within 30 days, or 45 days for CCPA
                requests.
              </p>
            </section>

            <section aria-labelledby="p8">
              <h2 id="p8" className="mb-8 font-heading text-heading-4">
                8. Children&rsquo;s privacy
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                Unwrap accounts are for people aged 16 and over. Younger family members can still take part in a
                family exchange when a parent or guardian adds them and manages their wishlist on their behalf, but
                they do not create their own account or provide personal data directly. If we learn that a child has
                created an account without the required consent, we will remove it.
              </p>
            </section>

            <section aria-labelledby="p9">
              <h2 id="p9" className="mb-8 font-heading text-heading-4">
                9. Cookies
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                We use essential cookies to keep you signed in and keep the site working, and we always need those. We
                only use optional analytics cookies, which help us understand how Unwrap is used, if you accept them in
                the cookie banner when you first visit.
              </p>
            </section>

            <section aria-labelledby="p10">
              <h2 id="p10" className="mb-8 font-heading text-heading-4">
                10. Security
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                We use encryption in transit and access controls to protect your data. No system is completely secure,
                but we work to keep Unwrap safe and will tell you if a breach puts your data at risk.
              </p>
            </section>

            <section aria-labelledby="p11">
              <h2 id="p11" className="mb-8 font-heading text-heading-4">
                11. Changes to this policy
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                If we make a material change to this policy, we&rsquo;ll email you or show a notice in Unwrap before it
                takes effect.
              </p>
            </section>

            <section aria-labelledby="p12">
              <h2 id="p12" className="mb-8 font-heading text-heading-4">
                12. Contact us
              </h2>
              <p className="text-body-base-regular text-text-secondary">
                Questions about this policy or your data? Email privacy@unwrap.ink.
              </p>
            </section>
          </div>

          <div className="flex flex-col gap-8 border-t border-border pt-20">
            <Button variant="link" href="/terms">
              Terms of service
            </Button>
            <span className="text-body-sm-regular text-text-secondary">privacy@unwrap.ink</span>
          </div>
        </div>
      </main>
    </div>
  );
}

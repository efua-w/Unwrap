import Link from "next/link";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

// Terms of service page. Public, no auth required. Board: Entry-Terms-default-m.
export const metadata = { title: "Terms of service — Unwrap" };

const SHORT_VERSION = [
  "Unwrap helps you run a gift exchange: start one, share a link, we draw names, everyone keeps a wishlist.",
  "You need to be 16 or older to create your own account.",
  "Be respectful: no harassment, no fake accounts, no gaming the draw.",
  "We help coordinate the exchange. Whether gifts actually get given is between you and your group.",
  "You can close your account whenever you like.",
];

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "Acceptance of these terms",
    body: "By creating an account or using Unwrap, you agree to these terms. If you don't agree, please don't use the service.",
  },
  {
    title: "What Unwrap does",
    body: "Unwrap lets you start a gift exchange, invite people with a link, collect everyone's wishlist, and draw names on the day you choose. We also let you leave an exchange, reveal your match early if everyone agrees, and keep a record of past exchanges.",
  },
  {
    title: "Who can use Unwrap",
    body: "You must be at least 16 years old to create an Unwrap account. A younger family member can still take part in a family exchange if a parent or guardian adds them and manages their entry, including their wishlist, on their behalf.",
  },
  {
    title: "Your account",
    body: "Unwrap doesn't use passwords. We sign you in with a one-time code sent to your email, so keeping access to that email account secure is your responsibility. Let us know straight away if you think someone else has access to your account.",
  },
  {
    title: "Your content",
    body: "You keep ownership of anything you add to Unwrap, such as your wishlist items and notes. By adding content, you give the people in your exchange permission to see it, and you give us permission to store and display it so the service works. Please keep it accurate and don't add anything unlawful, abusive, or that infringes someone else's rights.",
  },
  {
    title: "Exchanges and draws",
    body: "When an organiser starts a draw, Unwrap randomly matches each member with someone else in the exchange and keeps that match private to the person who received it, including from the organiser. Unwrap is a coordination tool: we don't guarantee that any gift is actually bought, given, or of any particular value, and we aren't responsible for disputes between members of an exchange.",
  },
  {
    title: "Acceptable use",
    body: "Don't use Unwrap to harass or impersonate anyone, create fake accounts, interfere with how a draw works, send spam, or try to access another member's private match. We can remove content or suspend accounts that break these rules.",
  },
  {
    title: "Intellectual property",
    body: "The Unwrap name, logo and the design of the service belong to Unwrap. These terms don't give you any rights to them beyond using the service as intended.",
  },
  {
    title: "Disclaimers",
    body: "Unwrap is provided as is. We work hard to keep it reliable, but we don't guarantee it will always be available, error-free, or uninterrupted.",
  },
  {
    title: "Limitation of liability",
    body: "To the extent the law allows, Unwrap isn't liable for indirect or consequential losses, including the value of any gift, arising from your use of the service.",
  },
  {
    title: "Suspending or closing your account",
    body: "You can close your account at any time from your profile settings. We may suspend or close an account that breaks these terms or puts other members at risk.",
  },
  {
    title: "Changes to these terms",
    body: "We may update these terms as Unwrap grows. We'll let you know by email or an in-app notice before a material change takes effect.",
  },
  {
    title: "Contact us",
    body: "Questions about these terms? Email hello@unwrap.ink.",
  },
];

export default function TermsPage() {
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
            <h1 className="text-heading-1">Terms of service</h1>
            <p className="text-body-sm-regular text-text-muted">Last updated 9 December 2026</p>
          </div>

          <section aria-labelledby="terms-short" className="flex flex-col gap-20 rounded-2xl bg-surface-subtle p-24">
            <h2 id="terms-short" className="font-heading text-heading-4">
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
            {SECTIONS.map((section, index) => (
              <section key={section.title} aria-labelledby={`t${index + 1}`}>
                <h2 id={`t${index + 1}`} className="mb-8 font-heading text-heading-4">
                  {index + 1}. {section.title}
                </h2>
                <p className="text-body-base-regular text-text-secondary">{section.body}</p>
              </section>
            ))}
          </div>

          <div className="flex flex-col gap-8 border-t border-border pt-20">
            <Button variant="link" href="/privacy">
              Privacy policy
            </Button>
            <span className="text-body-sm-regular text-text-secondary">hello@unwrap.ink</span>
          </div>
        </div>
      </main>
    </div>
  );
}

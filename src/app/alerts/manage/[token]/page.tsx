import type { Metadata } from "next";
import { MARKETS } from "@/config/markets";
import { AccountActions } from "@/components/alerts/AccountActions";
import { InvalidLink } from "@/components/alerts/InvalidLink";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { describeSearch } from "@/domain/search-summary";
import { parseSearchParams } from "@/domain/search-params";
import { manageSearch } from "@/app/alerts/actions";
import { loadManage, SEARCH_NAME_MAX } from "@/server/alerts/manage";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { FREQUENCY_LABEL } from "@/server/email/templates";
import { getSigningSecret } from "@/server/security/form-token";

export const metadata: Metadata = {
  title: "Manage your home alerts | Punya Homes",
  referrer: "no-referrer",
  robots: { index: false },
};

const FREQUENCY_OPTIONS = (["INSTANT", "DAILY", "WEEKLY"] as const).map((value) => ({ value, label: FREQUENCY_LABEL[value] }));

function summary(query: string): string {
  return describeSearch(parseSearchParams(Object.fromEntries(new URLSearchParams(query)), MARKETS).criteria, MARKETS);
}

/** Opening this page changes nothing; every change is a POST that re-checks the link. */
export default async function ManageAlertsPage({ params }: PageProps<"/alerts/manage/[token]">) {
  const { token } = await params;
  let data: Awaited<ReturnType<typeof loadManage>> = null;
  try {
    data = await loadManage(getDb(), token, getSigningSecret(getEnv()), new Date());
  } catch (err) {
    console.error("Manage page lookup failed", err instanceof Error ? err.name : "unknown error");
  }
  if (!data) return <InvalidLink />;
  const { subscriber, searches } = data;

  return (
    <Container className="py-16">
      <div className="max-w-2xl space-y-10">
        <div>
          <h1 className="text-3xl font-semibold">Manage your home alerts</h1>
          {subscriber.unsubscribedAt && (
            <p className="mt-4">You&apos;re unsubscribed from all home alerts, so every search is paused. Resume a search to get its alerts again.</p>
          )}
        </div>

        <section aria-labelledby="searches-heading" className="space-y-4">
          <h2 id="searches-heading" className="text-xl font-semibold">
            Your saved searches
          </h2>
          {searches.length === 0 ? (
            <p>You don&apos;t have any saved searches.</p>
          ) : (
            <ul className="space-y-4">
              {searches.map((s) => {
                const status = !s.confirmedAt ? "Waiting for confirmation" : s.pausedAt ? "Paused" : "On";
                return (
                  <li key={s.id} className="space-y-4 rounded-xl border border-border bg-white p-5">
                    <div>
                      <h3 className="text-lg font-semibold">{s.name}</h3>
                      <p className="text-sm text-charcoal/80">{summary(s.query)}</p>
                      <p className="mt-1 text-sm">
                        <span className="font-medium">Status:</span> {status} ·{" "}
                        <span className="font-medium">How often:</span> {FREQUENCY_LABEL[s.frequency]}
                      </p>
                    </div>
                    <form action={manageSearch} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="searchId" value={s.id} />
                      <input type="hidden" name="op" value="rename" />
                      <Input label="Search name" name="name" defaultValue={s.name} maxLength={SEARCH_NAME_MAX} required />
                      <Button type="submit" variant="secondary">
                        Rename
                      </Button>
                    </form>
                    <form action={manageSearch} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="searchId" value={s.id} />
                      <input type="hidden" name="op" value="frequency" />
                      <Select label="How often" name="frequency" defaultValue={s.frequency} options={FREQUENCY_OPTIONS} />
                      <Button type="submit" variant="secondary">
                        Save
                      </Button>
                    </form>
                    <div className="flex flex-wrap gap-2">
                      <form action={manageSearch}>
                        <input type="hidden" name="token" value={token} />
                        <input type="hidden" name="searchId" value={s.id} />
                        <input type="hidden" name="op" value={s.pausedAt ? "resume" : "pause"} />
                        <Button type="submit" variant="secondary">
                          {s.pausedAt ? "Resume" : "Pause"}
                        </Button>
                      </form>
                      <form action={manageSearch}>
                        <input type="hidden" name="token" value={token} />
                        <input type="hidden" name="searchId" value={s.id} />
                        <input type="hidden" name="op" value="delete" />
                        <Button type="submit" variant="ghost">
                          Delete search
                        </Button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <AccountActions token={token} unsubscribed={subscriber.unsubscribedAt !== null} />
      </div>
    </Container>
  );
}

import type { AccessResolution } from "@/server/config/access";
import type { AppEnv } from "@/server/config/env";

type IdxEnv = Pick<AppEnv, "PROPERTY_DATA_PROVIDER" | "IDX_INTEGRATION_KIND" | "IDX_AUTHORIZATION_CONFIRMED">;

/** Read-only status. Shows only these three env values, never credentials or secrets. */
export function IdxStatusPanel({ env, access }: { env: IdxEnv; access: AccessResolution }) {
  return (
    <section aria-labelledby="idx-status-heading" className="rounded-lg border border-border bg-white p-4">
      <h2 id="idx-status-heading" className="font-serif text-xl text-navy-900">
        IDX and site access
      </h2>
      <p className="mt-1 text-sm text-charcoal">Read-only. These are set on the server, not here.</p>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[14rem_1fr]">
        <dt className="font-medium text-charcoal">Provider</dt>
        <dd>{env.PROPERTY_DATA_PROVIDER}</dd>
        <dt className="font-medium text-charcoal">Kind</dt>
        <dd>{env.IDX_INTEGRATION_KIND ?? "Not set"}</dd>
        <dt className="font-medium text-charcoal">Authorization confirmed</dt>
        <dd>{env.IDX_AUTHORIZATION_CONFIRMED ? "Yes" : "No"}</dd>
        <dt className="font-medium text-charcoal">Credentials</dt>
        <dd>No IDX credentials are defined yet (decision D5).</dd>
        <dt className="font-medium text-charcoal">Site access</dt>
        <dd>
          <span className="font-semibold">{access.isPublic ? "Public" : "Private"}</span>
          {access.reasons.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {access.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </dd>
      </dl>
    </section>
  );
}

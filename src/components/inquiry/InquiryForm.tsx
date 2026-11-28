"use client";

import { useActionState, useEffect, useState } from "react";
import { submitInquiry, type InquiryFormState } from "@/app/inquiry/actions";
import { BATH_OPTIONS, BED_OPTIONS, MAX_PRICE_OPTIONS, MIN_PRICE_OPTIONS } from "@/components/search/options";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { todayInChicago, type FieldErrors, type InquiryKind } from "@/domain/inquiry";
import type { SiteSettings } from "@/server/settings/site-settings";
import { ConsentNotice } from "./ConsentNotice";

export type InquiryListing = { id: string; address: string | null; mlsId: string | null };

type Props = {
  kind: InquiryKind;
  listing?: InquiryListing;
  /** kind "saved_homes": ids of the saved homes to send (available ones only). */
  savedListingIds?: string[];
  initialToken: string;
  /** Called with the token each submission returns, so a parent can hand it to the next form. */
  onToken?: (token: string) => void;
  settings: Pick<SiteSettings, "agentLicensedName" | "brokerageName">;
};

const SUBMIT_LABEL: Record<InquiryKind, string> = {
  showing: "Request a Showing",
  question: "Send Question",
  contact: "Send Message",
  property_info: "Send Message",
  consultation: "Request Consultation",
  saved_homes: "Send to Punya",
};

const MESSAGE_LABEL: Record<InquiryKind, string> = {
  contact: "Message",
  question: "Your question",
  property_info: "Message (optional)",
  showing: "Additional message",
  consultation: "Message",
  saved_homes: "Message (optional)",
};

const TIME_OPTIONS = [
  { value: "", label: "Select a time" },
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
  { value: "specific", label: "A specific time" },
];

const SUCCESS_SHOWING = "Your showing request has been received. Punya will contact you to confirm availability.";
const SUCCESS_OTHER = "Thank you — your message has been sent. Punya will get back to you soon.";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-red-700">
      {message}
    </p>
  );
}

export function InquiryForm({ kind, listing, savedListingIds, initialToken, onToken, settings }: Props) {
  // The server action is passed directly (not wrapped) so the form still works without JavaScript.
  const [state, formAction, pending] = useActionState<InquiryFormState, FormData>(submitInquiry, {
    status: "idle",
    token: initialToken,
  });
  useEffect(() => {
    onToken?.(state.token);
  }, [state.token, onToken]);
  const [dismissedToken, setDismissedToken] = useState<string | null>(null);
  const [bucket, setBucket] = useState<string | null>(null);

  if (state.status === "success" && state.token !== dismissedToken) {
    return (
      <div>
        <p role="status" className="rounded-lg bg-surface-muted p-4 text-charcoal">
          {state.kind === "showing" ? SUCCESS_SHOWING : SUCCESS_OTHER}
        </p>
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setDismissedToken(state.token)}>
            Send another message
          </Button>
        </div>
      </div>
    );
  }

  const values: Record<string, string> = state.status === "error" ? state.values : {};
  const errors: FieldErrors = state.status === "error" ? state.errors : {};
  const currentBucket = bucket ?? values.preferredTime ?? "";

  const errId = (key: keyof FieldErrors) => `inquiry-${kind}-err-${key}`;
  const describe = (...keys: (keyof FieldErrors)[]) => {
    const ids = keys.filter((k) => errors[k]).map(errId);
    return {
      "aria-describedby": ids.length ? ids.join(" ") : undefined,
      "aria-invalid": ids.length ? true : undefined,
    };
  };
  const summary = Object.values(errors).filter(Boolean);

  return (
    <form action={formAction} className="relative flex flex-col gap-4">
      {summary.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Please fix the following:</p>
          <ul className="list-disc pl-5">
            {summary.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <input type="hidden" name="token" value={state.token} />
      <input type="hidden" name="kind" value={kind} />
      {listing && <input type="hidden" name="listingId" value={listing.id} />}
      {savedListingIds && <input type="hidden" name="savedListingIds" value={savedListingIds.join(",")} />}

      {/* Honeypot: real visitors never see or fill this. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <Input label="Website" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {kind === "showing" && listing && (
        <>
          <Input label="Property address" readOnly value={listing.address ?? "Address available on request"} />
          <Input label="Property identifier (MLS #)" readOnly value={listing.mlsId ?? ""} />
        </>
      )}

      <div>
        <Input label="Name" name="name" autoComplete="name" required defaultValue={values.name ?? ""} {...describe("name")} />
        <FieldError id={errId("name")} message={errors.name} />
      </div>
      <div>
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={values.email ?? ""}
          {...describe("email", "contact")}
        />
        <FieldError id={errId("email")} message={errors.email} />
      </div>
      <div>
        <Input
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={values.phone ?? ""}
          {...describe("phone", "contact")}
        />
        <FieldError id={errId("phone")} message={errors.phone} />
        <FieldError id={errId("contact")} message={errors.contact} />
      </div>

      {kind === "showing" && (
        <>
          <div>
            <Input
              label="Preferred showing date"
              name="preferredDate"
              type="date"
              min={todayInChicago(new Date())}
              suppressHydrationWarning
              defaultValue={values.preferredDate ?? ""}
              {...describe("preferredDate")}
            />
            <FieldError id={errId("preferredDate")} message={errors.preferredDate} />
          </div>
          <div>
            <Select
              label="Preferred time"
              name="preferredTime"
              options={TIME_OPTIONS}
              defaultValue={values.preferredTime ?? ""}
              onChange={(e) => setBucket(e.target.value)}
              {...describe("preferredTime")}
            />
            <FieldError id={errId("preferredTime")} message={errors.preferredTime} />
          </div>
          {currentBucket === "specific" && (
            <div>
              <Input
                label="Specific time"
                name="specificTime"
                type="time"
                min="08:00"
                max="20:00"
                defaultValue={values.specificTime ?? ""}
                {...describe("specificTime")}
              />
              <FieldError id={errId("specificTime")} message={errors.specificTime} />
            </div>
          )}
        </>
      )}

      {kind === "consultation" && (
        <>
          <Input label="Preferred location" name="location" defaultValue={values.location ?? ""} />
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-1 text-sm font-medium text-charcoal">Price range</legend>
            <Select label="Minimum price" hideLabel name="minPrice" options={MIN_PRICE_OPTIONS} defaultValue={values.minPrice ?? ""} />
            <Select label="Maximum price" hideLabel name="maxPrice" options={MAX_PRICE_OPTIONS} defaultValue={values.maxPrice ?? ""} />
          </fieldset>
          <Select label="Bedrooms" name="beds" options={BED_OPTIONS} defaultValue={values.beds ?? ""} />
          <Select label="Bathrooms" name="baths" options={BATH_OPTIONS} defaultValue={values.baths ?? ""} />
        </>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`inquiry-${kind}-message`} className="text-sm font-medium text-charcoal">
          {MESSAGE_LABEL[kind]}
        </label>
        <textarea
          id={`inquiry-${kind}-message`}
          name="message"
          rows={4}
          maxLength={2000}
          defaultValue={values.message ?? ""}
          className="rounded-lg border border-border bg-white px-3 py-2 text-charcoal"
          {...describe("message")}
        />
        <FieldError id={errId("message")} message={errors.message} />
      </div>

      <ConsentNotice settings={settings} />

      <label className="flex items-start gap-2 text-sm text-charcoal">
        <input type="checkbox" name="marketingConsent" defaultChecked={values.marketingConsent === "on"} className="mt-1 size-4" />
        Also email me occasional Middle Tennessee market updates (optional)
      </label>

      <div>
        <Button type="submit" disabled={pending}>
          {SUBMIT_LABEL[kind]}
        </Button>
      </div>
    </form>
  );
}

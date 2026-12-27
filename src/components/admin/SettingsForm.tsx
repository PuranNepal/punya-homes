"use client";

import { useActionState, type ReactNode } from "react";
import type { SaveSettingsState } from "@/app/admin/(protected)/settings/actions";
import { Button } from "@/components/ui/Button";
import { MARKETS } from "@/config/markets";
import { COMPLIANCE_FIELDS } from "@/domain/settings-fields";
import type { EditableSettings } from "@/server/settings/settings-schema";

type FieldName = keyof EditableSettings;
type Values = Partial<Record<FieldName, string | string[]>>;

const NOTE = "Broker approval required";
const INPUT_CLASS = "rounded-lg border border-border bg-white px-3 text-charcoal aria-[invalid=true]:border-red-700";

type FieldProps = {
  name: FieldName;
  label: string;
  value: string;
  error?: string;
  kind?: "text" | "tel" | "email" | "textarea";
  hint?: string;
};

function Field({ name, label, value, error, kind = "text", hint }: FieldProps) {
  const compliance = (COMPLIANCE_FIELDS as readonly string[]).includes(name);
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  const common = {
    id: name,
    name,
    defaultValue: value,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: INPUT_CLASS,
  } as const;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <label htmlFor={name} className="text-sm font-medium text-charcoal">
          {label}
        </label>
        {compliance && <span className="text-xs font-semibold text-gold-700">{NOTE}</span>}
      </div>
      {kind === "textarea" ? (
        <textarea {...common} rows={4} className={`${INPUT_CLASS} py-2`} />
      ) : (
        <input {...common} type={kind} className={`${INPUT_CLASS} min-h-11`} />
      )}
      {hint && (
        <p id={hintId} className="text-xs text-gray-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-lg border border-border p-4">
      <legend className="px-1 font-serif text-xl text-navy-900">{title}</legend>
      {children}
    </fieldset>
  );
}

function CheckboxGroup({
  name,
  legend,
  selected,
  error,
}: {
  name: "serviceAreaSlugs" | "featuredSlugs";
  legend: string;
  selected: string[];
  error?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <fieldset aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined}>
      <legend className="text-sm font-medium text-charcoal">{legend}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MARKETS.map((m) => (
          <label key={m.slug} className="flex min-h-11 items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" name={name} value={m.slug} defaultChecked={selected.includes(m.slug)} />
            {m.name}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function SettingsForm({
  initial,
  action,
}: {
  initial: EditableSettings;
  action: (prev: SaveSettingsState, formData: FormData) => Promise<SaveSettingsState>;
}) {
  const [state, formAction, pending] = useActionState<SaveSettingsState, FormData>(action, { status: "idle" });
  const errors = state.status === "error" ? state.errors : {};
  // After a failed save, keep what was typed instead of snapping back to the saved values.
  const submitted: Values = state.status === "error" ? (state.values ?? {}) : {};
  const text = (name: FieldName): string => {
    const typed = submitted[name];
    if (typeof typed === "string") return typed;
    const saved = initial[name];
    return typeof saved === "string" ? saved : "";
  };
  const list = (name: "serviceAreaSlugs" | "featuredSlugs"): string[] => {
    const typed = submitted[name];
    return Array.isArray(typed) ? typed : initial[name];
  };
  const f = (name: FieldName, label: string, kind?: FieldProps["kind"], hint?: string) => (
    <Field name={name} label={label} kind={kind} hint={hint} value={text(name)} error={errors[name]} />
  );

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <Section title="Agent and brokerage">
        {f("agentDisplayName", "Agent display name")}
        {f("agentLicensedName", "Agent licensed name")}
        {f("agentTitle", "Agent title")}
        {f("brokerageName", "Brokerage name")}
        {f("brokeragePhone", "Brokerage phone", "tel", "Example: (615) 555-0100")}
      </Section>
      <Section title="Contact">
        {f("agentPhone", "Agent phone", "tel")}
        {f("agentEmail", "Agent email", "email")}
      </Section>
      <Section title="Homepage text">
        {f("heroHeadline", "Hero headline")}
        {f("heroSubtext", "Hero subtext", "textarea")}
        {f("whyPunyaIntro", "Why Punya intro", "textarea")}
        {f("consultationText", "Consultation text", "textarea")}
      </Section>
      <Section title="About page">
        {f("aboutIntroduction", "About introduction", "textarea")}
        {f("portraitUrl", "Portrait image path", "text", "A local image path such as /punya-portrait.jpg")}
        {f("portraitAlt", "Portrait alt text")}
      </Section>
      <Section title="Service areas">
        <CheckboxGroup name="serviceAreaSlugs" legend="Areas we serve" selected={list("serviceAreaSlugs")} error={errors.serviceAreaSlugs} />
        <CheckboxGroup name="featuredSlugs" legend="Featured areas (up to 8, in this order)" selected={list("featuredSlugs")} error={errors.featuredSlugs} />
      </Section>
      <Section title="Disclaimers">
        {f("idxDisclaimerText", "IDX disclaimer", "textarea")}
        {f("fairHousingStatement", "Fair housing statement", "textarea")}
      </Section>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>
          Save settings
        </Button>
        {state.status === "saved" && (
          <p role="status" className="font-semibold text-navy-900">
            Settings saved.
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" className="font-semibold text-red-700">
            Some settings were not saved. Fix the fields marked below.
          </p>
        )}
      </div>
    </form>
  );
}

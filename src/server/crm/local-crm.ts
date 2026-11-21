import type { CrmProvider } from "./crm-provider";

/** Leads already live in our own database, so there is nothing to sync. */
export class LocalCrmProvider implements CrmProvider {
  readonly key = "local";
  async syncInquiry(): Promise<void> {}
}

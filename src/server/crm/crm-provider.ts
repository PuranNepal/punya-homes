export interface CrmProvider {
  readonly key: string;
  syncInquiry(inquiryId: string): Promise<void>;
}

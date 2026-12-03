/** Şikâyet nedenleri — istemci ve sunucu aynı listeyi kullanır. */
export const REPORT_REASONS = [
  "harassment",
  "threat",
  "hate",
  "sexual",
  "private_media",
  "doxxing",
  "spam",
  "copyright",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_DETAILS_MAX = 500;

export const isReportReason = (v: unknown): v is ReportReason =>
  typeof v === "string" && (REPORT_REASONS as readonly string[]).includes(v);

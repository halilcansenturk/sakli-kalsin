/** İstemciye yalnız kod döner; iç ayrıntı veya veri sızdırılmaz. */
export type ErrorCode =
  | "invalid_input"
  | "not_found"
  | "unauthorized"
  | "forbidden_origin"
  | "campaign_closed"
  | "box_closed"
  | "already_submitted"
  | "locked"
  | "no_edits_left"
  | "version_conflict"
  | "idempotency_conflict"
  | "unsupported_media_type"
  | "internal";

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400,
  not_found: 404,
  unauthorized: 401,
  forbidden_origin: 403,
  campaign_closed: 410,
  box_closed: 410,
  already_submitted: 409,
  locked: 403,
  no_edits_left: 409,
  version_conflict: 409,
  idempotency_conflict: 409,
  unsupported_media_type: 415,
  internal: 500,
};

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public details?: Record<string, string>,
  ) {
    super(code);
  }
  get status() {
    return STATUS[this.code];
  }
}

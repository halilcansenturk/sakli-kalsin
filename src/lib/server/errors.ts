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
  | "payload_too_large"
  | "too_many_requests"
  | "search_unavailable"
  | "human_required"
  | "bot_unavailable"
  | "box_full"
  | "forbidden"
  | "reauth_required"
  | "paused"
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
  payload_too_large: 413,
  too_many_requests: 429,
  search_unavailable: 503,
  human_required: 403,
  bot_unavailable: 503,
  box_full: 409,
  forbidden: 403,
  reauth_required: 403,
  paused: 503,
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

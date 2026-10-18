export type DomainErrorCode =
  | "version_conflict" | "offer_quote_mismatch" | "order_quote_mismatch"
  | "commission_waiver_required" | "public_projection_invalid"
  | "entity_invariant_failed";

export class DomainError extends Error {
  constructor(readonly code: DomainErrorCode, message: string = code) {
    super(message);
    this.name = "DomainError";
  }
}

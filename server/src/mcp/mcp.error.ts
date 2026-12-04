export class SourceGuardError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
    readonly extra?: { edit_index?: number; occurrences?: number; find_preview?: string },
  ) {
    super(message);
  }
}

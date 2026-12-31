/** An error whose message was written for the user. Anything else (database, network) must stay hidden. */
export class UserError extends Error {}

/** The saved portfolio is not the one this plan was made from. The page should load it again. */
export class PortfolioChangedError extends UserError {
  constructor() {
    super("Your portfolio changed since this page loaded, so nothing was saved. Please check the updated numbers and try again.");
  }
}

export function userMessage(error: unknown, fallback: string): string {
  return error instanceof UserError ? error.message : fallback;
}

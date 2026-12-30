/** An error whose message was written for the user. Anything else (database, network) must stay hidden. */
export class UserError extends Error {}

export function userMessage(error: unknown, fallback: string): string {
  return error instanceof UserError ? error.message : fallback;
}

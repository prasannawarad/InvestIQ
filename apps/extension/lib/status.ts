export type AppStatus = "checking" | "offline" | "demo" | "signedIn" | "signedOut";

/** Asks the InvestIQ app how it is doing. The popup has host permission, so the app's cookies are sent. */
export async function checkAppStatus(appUrl: string): Promise<AppStatus> {
  try {
    const response = await fetch(`${appUrl}/api/status`, { credentials: "include", signal: AbortSignal.timeout(6_000) });
    const body = (await response.json()) as { app?: string; demo?: boolean; signedIn?: boolean };
    if (!response.ok || body.app !== "investiq") return "offline";
    if (body.demo) return "demo";
    return body.signedIn ? "signedIn" : "signedOut";
  } catch {
    return "offline";
  }
}

export const STATUS_TEXT: Record<AppStatus, { title: string; detail: string }> = {
  checking: { title: "Checking…", detail: "Looking for InvestIQ." },
  offline: { title: "Not connected", detail: "We could not reach InvestIQ. Open the app, then try again." },
  demo: { title: "Connected, demo mode", detail: "Kuber answers using the example portfolio. No sign-in needed." },
  signedIn: { title: "Signed in", detail: "Kuber cannot see your portfolio from other sites yet, so answers there are general." },
  signedOut: { title: "Signed out", detail: "Open the app to sign in." },
};

/** Lets the extension popup say whether the app is reachable and signed in. Returns no personal data. */
import { isLocalDemoMode } from "../../../lib/localDemo";
import { createSupabaseRouteClient } from "../../../lib/supabaseRoute";

export const dynamic = "force-dynamic";

export async function GET() {
  let signedIn = false;
  if (!isLocalDemoMode) {
    try {
      const client = await createSupabaseRouteClient();
      signedIn = Boolean((await client.auth.getUser()).data.user);
    } catch {
      signedIn = false;
    }
  }
  return Response.json({ app: "investiq", demo: isLocalDemoMode, signedIn }, { headers: { "Cache-Control": "no-store" } });
}

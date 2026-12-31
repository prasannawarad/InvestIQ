"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../app/components/auth/AuthProvider";
import { supabase } from "./supabase";
import { getDashboardData, type SupabaseDashboardData } from "./supabaseData";

/** Loads the signed-in user's data. Call `reload` after saving, so the page shows what was stored. */
export function useDashboard() {
  const { user } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<SupabaseDashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      setData(await getDashboardData(supabase, userId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    getDashboardData(supabase, userId).then(
      (next) => active && setData(next),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [userId]);

  return { userId, data, failed, reload };
}

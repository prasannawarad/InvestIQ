"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../../../lib/supabase";
import { DEMO_USER } from "../../../lib/demoUser";
import { authMessage, SIGN_IN_UNREACHABLE } from "../../../lib/authError";
import { createDemoSession, isLocalDemoMode, leaveVisitorDemo, readDemoSessionFlag, writeDemoSessionFlag } from "../../../lib/localDemo";

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  isAuthenticated: boolean;
  loading: boolean;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    // Demo sign-in lives in localStorage, so it is read after mount (reading it during render breaks hydration).
    const initialSession = isLocalDemoMode
      ? Promise.resolve(readDemoSessionFlag() ? createDemoSession() : null)
      : supabase.auth.getSession().then(({ data }) => data.session ?? null);

    initialSession
      .catch(() => null)
      .then((next) => {
        if (!mounted) return;
        setSession(next);
        setLoading(false);
      });

    if (isLocalDemoMode) {
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isAuthenticated: Boolean(session),
      loading,
      signInWithGoogle: async () => {
        if (isLocalDemoMode) {
          writeDemoSessionFlag(true);
          setSession(createDemoSession());
          setLoading(false);
          return { error: null };
        }
        // Google sign-in leaves this page, so check first: otherwise the visitor lands on a browser error page.
        try {
          await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()}/auth/v1/health`, {
            mode: "no-cors",
            signal: AbortSignal.timeout(6_000),
          });
        } catch {
          return { error: SIGN_IN_UNREACHABLE };
        }
        const redirectTo = `${window.location.origin}/home`;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo },
        });
        return { error: error ? authMessage(error) : null };
      },
      signInWithPassword: async (email: string, password: string) => {
        if (isLocalDemoMode) {
          const matchesDemoUser =
            email.trim().toLowerCase() === DEMO_USER.email.toLowerCase() && password === DEMO_USER.password;
          if (!matchesDemoUser) {
            return { error: "Demo mode has one account. Use the Priya Sharma details shown on this page." };
          }

          writeDemoSessionFlag(true);
          setSession(createDemoSession());
          setLoading(false);
          return { error: null };
        }
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error ? authMessage(error) : null };
      },
      signUpWithPassword: async (email: string, password: string) => {
        if (isLocalDemoMode) {
          const matchesDemoUser =
            email.trim().toLowerCase() === DEMO_USER.email.toLowerCase() && password === DEMO_USER.password;
          if (!matchesDemoUser) {
            return { error: "Demo mode has one account. Use the Priya Sharma details shown on this page." };
          }

          writeDemoSessionFlag(true);
          setSession(createDemoSession());
          setLoading(false);
          return { error: null };
        }
        const { error } = await supabase.auth.signUp({ email, password });
        return { error: error ? authMessage(error) : null };
      },
      signOut: async () => {
        if (isLocalDemoMode) {
          writeDemoSessionFlag(false);
          if (leaveVisitorDemo()) return;
          setSession(null);
          setLoading(false);
          return;
        }
        await supabase.auth.signOut();
      },
    }),
    [session, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

"use client";

import { useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { colors, typography } from "@investiq/ui/tokens";
import { Sidebar } from "../Sidebar";
import { FloatingKuber } from "../FloatingKuber";
import { DemoNotice } from "../DemoNotice";
import { useAuth } from "./AuthProvider";

const protectedPrefixes = [
  "/home",
  "/current",
  "/preview",
  "/Kuber",
  "/rebalance",
  "/settings",
  "/profile",
  "/extension",
  "/help",
  "/panic",
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, loading } = useAuth();

  const isProtectedRoute = useMemo(() => {
    return protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }, [pathname]);

  useEffect(() => {
    if (loading) return;

    if (!isAuthenticated && isProtectedRoute) {
      router.replace("/");
      return;
    }

    if (isAuthenticated && pathname === "/") {
      router.replace("/home");
    }
  }, [loading, isAuthenticated, isProtectedRoute, pathname, router]);

  const showChrome = isAuthenticated && pathname !== "/" && pathname !== "/panic";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ color: colors.textMuted }}>
        <span style={{ fontFamily: typography.sans }}>Checking session...</span>
      </div>
    );
  }

  if (!isAuthenticated && isProtectedRoute) {
    return null;
  }

  return (
    <MotionConfig reducedMotion="user">
      {showChrome ? <Sidebar /> : null}
      {showChrome ? <DemoNotice className="px-4 pt-4 sm:px-6 md:ml-60 md:px-8" /> : null}
      {children}
      {/* Room to scroll the last controls clear of the Kuber button on phones. */}
      {showChrome ? <div aria-hidden className="h-20 md:hidden" /> : null}
      {showChrome ? <FloatingKuber /> : null}
    </MotionConfig>
  );
}

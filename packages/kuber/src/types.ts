import type { MarketContext, Portfolio, UserProfile } from "@investiq/data";

export interface KuberContext {
  userProfile: UserProfile;
  portfolio: Portfolio;
  marketContext: MarketContext;
}

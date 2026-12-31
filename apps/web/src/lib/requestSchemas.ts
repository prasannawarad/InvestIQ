/** What each public API route accepts. Shapes come from `@investiq/data`; size limits are added here. */
import {
  GoalSchema,
  MarketContextSchema,
  PortfolioSchema,
  RebalanceRecommendationSchema,
  UserProfileSchema,
} from "@investiq/data";
import { z } from "zod";

/** Largest request body per kind of route, in bytes. The demo portfolio is about 7 KB. */
export const MAX_BODY_BYTES = 100_000;
export const MAX_SPEAK_BODY_BYTES = 20_000;

/** Turns sent to the model. The widget and the extension already trim to this. */
const MAX_TURNS = 12;
const MAX_MESSAGE_CHARS = 4_000;

/** Optional text we only quote in a prompt: too long is cut, wrong type is ignored. */
const clipped = (max: number) =>
  z
    .string()
    .transform((s) => s.slice(0, max))
    .optional()
    .catch(undefined);

const BoundedPortfolioSchema = PortfolioSchema.extend({
  holdings: PortfolioSchema.shape.holdings.max(200),
});
const GoalsSchema = z.array(GoalSchema).max(50);

/** The browser's own copy of the demo data, so Kuber's numbers match the screen. */
export const DemoSnapshotSchema = z.object({
  userProfile: UserProfileSchema.extend({ goals: GoalsSchema }),
  portfolio: BoundedPortfolioSchema,
  marketContext: MarketContextSchema,
});
export type DemoSnapshot = z.infer<typeof DemoSnapshotSchema>;

/** A bad snapshot must not break the reply, so it is dropped and the fixtures are used. */
const demoSnapshot = DemoSnapshotSchema.optional().catch(undefined);

export const ChatRequestSchema = z.object({
  mode: z.string().max(40).optional(),
  stream: z.boolean().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(12_000, "That message is too long. Please shorten it and try again."),
      }),
    )
    .max(100, "This chat is too long. Please start a new one.")
    .transform((turns) =>
      turns
        .filter((turn) => turn.content.trim())
        .slice(-MAX_TURNS)
        .map((turn) => ({ ...turn, content: turn.content.slice(0, MAX_MESSAGE_CHARS) })),
    )
    .refine((turns) => turns.some((turn) => turn.role === "user"), "Type a question first."),
  context: z
    .object({
      title: clipped(300),
      url: clipped(500),
      excerpt: clipped(1_200),
      classified: z.object({ badgeLabel: clipped(80) }).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  demoSnapshot,
});
export type ReadingContext = z.infer<typeof ChatRequestSchema>["context"];

export const JargonRequestSchema = z.object({
  term: z.string().trim().min(1, "Send a term to explain.").max(200, "That term is too long."),
  stream: z.boolean().optional(),
  demoSnapshot,
});

const ScenarioNameSchema = z.enum([
  "market-drop-20",
  "market-drop-30",
  "inflation-stays-high",
  "withdraw-20-percent",
  "lose-job-need-emergency",
]);

export const NarrateRequestSchema = z.object({
  recommendation: RebalanceRecommendationSchema.extend({
    trades: RebalanceRecommendationSchema.shape.trades.max(50),
    goal_impacts: RebalanceRecommendationSchema.shape.goal_impacts.max(50),
  }),
  scenario: z.object({ scenario: ScenarioNameSchema, projected_total_value: z.number() }).optional(),
  stream: z.boolean().optional(),
  demoSnapshot,
});

export const SpeakRequestSchema = z.object({
  text: z.string().trim().min(1, "Send some text to read aloud.").transform((s) => s.slice(0, 4_800)),
});

export const RebalanceRequestSchema = z.object({
  portfolio: BoundedPortfolioSchema,
  goals: GoalsSchema.default([]),
  /** What the user puts aside each month. Goal dates depend on it. */
  monthly_savings: z.number().min(0).default(0),
  source: z.enum(["drift", "scenario", "panic"]).default("drift"),
  target: z.record(z.number()).optional(),
});

export const ScenarioRequestSchema = z.object({
  portfolio: BoundedPortfolioSchema,
  scenario: ScenarioNameSchema.default("market-drop-20"),
});

export const MatchesRequestSchema = z.object({
  filters: z.object({
    money_to_invest: z.number(),
    per_position_cap: z.number(),
    industries: z.array(z.string().max(60)).max(30),
    sizes: z.array(z.enum(["small", "medium", "large"])).max(3),
    risk: z.enum(["low", "medium", "high"]),
    asset_classes: z.array(z.enum(["equity", "debt", "gold", "cash"])).max(4),
    geography: z.array(z.enum(["domestic", "international"])).max(2),
    keywords: z.array(z.string().max(60)).max(30),
  }),
  userProfile: UserProfileSchema.extend({ goals: GoalsSchema }),
  portfolio: BoundedPortfolioSchema,
});

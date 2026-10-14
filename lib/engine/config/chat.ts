import "server-only";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";

// Coach chat and technique diagram provider. Anthropic model checked 2026-10-13
// against the claude-api skill (claude-opus-5-5, current default); Gemini follows
// the analysis engine's main model and its review date.

export type ChatProvider = "anthropic" | "gemini";
export type ChatProviderSetting = "auto" | ChatProvider;

export interface ChatConfig {
  /** "auto" = Anthropic when ANTHROPIC_API_KEY is set, else Gemini. */
  provider: ChatProviderSetting;
  anthropic: { model: string; reviewBy: string };
  gemini: { model: string; reviewBy: string };
}

export const CHAT_CONFIG: ChatConfig = {
  provider: "auto",
  anthropic: { model: "claude-opus-5-5", reviewBy: "2027-01-13" },
  gemini: { model: ENGINE_CONFIG.main.id, reviewBy: ENGINE_CONFIG.main.reviewBy },
};

/** Provider to use given the keys in env; null when the chosen provider has no key. */
export function resolveProvider(
  env: NodeJS.ProcessEnv = process.env,
  setting: ChatProviderSetting = CHAT_CONFIG.provider,
): ChatProvider | null {
  const hasAnthropic = Boolean(env.ANTHROPIC_API_KEY);
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  if (setting === "anthropic") return hasAnthropic ? "anthropic" : null;
  if (setting === "gemini") return hasGemini ? "gemini" : null;
  if (hasAnthropic) return "anthropic";
  return hasGemini ? "gemini" : null;
}

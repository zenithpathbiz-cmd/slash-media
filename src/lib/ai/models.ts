import "server-only";

// Models are called through Vercel AI Gateway: one bill, automatic fallback, and on Vercel no API key
// is needed (the deployment's OIDC token is used). Change the models with environment variables.
//  smart: careful writing, regional languages, fact-check  → Claude
//  fast:  short, high-volume tasks (headlines, social, scripts) → Gemini Flash (cheap)
export const MODELS = {
  smart: process.env.AI_MODEL_SMART || "anthropic/claude-sonnet-5",
  fast: process.env.AI_MODEL_FAST || "google/gemini-3.5-flash",
} as const;
export type Tier = keyof typeof MODELS;

export const isAiConfigured = Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL);

/** Primary model plus the other tier as a fallback if the primary provider is down. */
export function modelFor(tier: Tier) {
  const primary = MODELS[tier];
  const backup = tier === "smart" ? MODELS.fast : MODELS.smart;
  return { model: primary, providerOptions: { gateway: { models: [backup] } } };
}

export const AI_GATEWAY_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

// Streaming career-coach chat: fast / cost-effective.
export const CHAT_MODEL = "gemini-flash-latest";

// Structured-output paths (résumé analysis + interview scoring).
// flash for reliability on free-tier keys — gemini-2.5-pro has very tight free-
// tier rate limits and 429s on résumé-sized inputs. Switch back to
// "gemini-2.5-pro" for higher-quality analysis once your key has paid quota.
export const ANALYSIS_MODEL = "gemini-flash-latest";

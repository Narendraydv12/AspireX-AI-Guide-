// Shared CORS helper. Replaces the previous wildcard ('*') origin with an
// allowlist. Add your deployed origins via the ALLOWED_ORIGINS secret
// (comma-separated) on the Supabase project.

const DEFAULT_ALLOWED = [
  "http://localhost:8080",
  "http://localhost:5173",
  "https://aspirex-career-companion.lovable.app",
];

function allowedOrigins(): string[] {
  const env = Deno.env.get("ALLOWED_ORIGINS");
  const extra = env
    ? env.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  return [...DEFAULT_ALLOWED, ...extra];
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = allowedOrigins();
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { AI_GATEWAY_URL, ANALYSIS_MODEL } from "../_shared/ai.ts";

// deno-lint-ignore no-explicit-any
function safeParse(s: string): any | null {
  if (!s) return null;
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a !== -1 && b !== -1 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* give up */ } }
  return null;
}

serve(async (req) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeaders(origin);
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    const { data: allowed, error: rlErr } = await userClient.rpc("check_rate_limit", {
      _bucket: "match_job", _max: 40, _window_seconds: 86400,
    });
    if (rlErr) console.error("rate-limit rpc error:", rlErr);
    else if (allowed === false) return json({ error: "Daily limit reached. Try again tomorrow." }, 429);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    const { applicationId } = await req.json();
    if (!applicationId) return json({ error: "Missing applicationId" }, 400);

    const { data: app, error: aErr } = await userClient
      .from("applications").select("title, company, description").eq("id", applicationId).maybeSingle();
    if (aErr || !app) return json({ error: "Job not found" }, 404);
    if (!app.description || String(app.description).trim().length < 30) {
      return json({ error: "Add a job description first so we can score the match." }, 422);
    }

    const { data: cp } = await userClient.from("career_profile").select("target_role, skills").maybeSingle();
    const skills: string[] = Array.isArray(cp?.skills)
      // deno-lint-ignore no-explicit-any
      ? (cp!.skills as any[]).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean) : [];

    const system =
      `You are a technical recruiter assessing candidate-job fit. Given the candidate's skills and target role, ` +
      `score how well they match this job. Return ONLY JSON: ` +
      `{ "match_score": <0-100>, "matched": ["requirements the candidate clearly meets"], "missing": ["key requirements they lack"], "rationale": "<2-3 sentences, specific>" }.`;
    const userMsg =
      `Candidate target role: ${cp?.target_role || "(unknown)"}\nCandidate skills: ${skills.join(", ") || "(none listed)"}\n\n` +
      `JOB: ${app.title}${app.company ? ` at ${app.company}` : ""}\nDESCRIPTION:\n${String(app.description).slice(0, 6000)}\n\nReturn the JSON.`;

    const resp = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: { "Authorization": `Bearer ${GEMINI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ANALYSIS_MODEL,
        messages: [{ role: "system", content: system }, { role: "user", content: userMsg }],
        response_format: { type: "json_object" },
        stream: false,
      }),
    });
    if (!resp.ok) {
      if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
      if (resp.status === 402) return json({ error: "Payment required" }, 402);
      return json({ error: "AI service error" }, 500);
    }
    const data = await resp.json();
    const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
    if (!parsed) return json({ error: "Could not score this job. Please try again." }, 502);

    const n = Number(parsed.match_score);
    const match_score = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
    const match_notes = {
      matched: Array.isArray(parsed.matched) ? parsed.matched : [],
      missing: Array.isArray(parsed.missing) ? parsed.missing : [],
      rationale: typeof parsed.rationale === "string" ? parsed.rationale : "",
    };

    const { error: upErr } = await userClient
      .from("applications").update({ match_score, match_notes }).eq("id", applicationId).eq("user_id", user.id);
    if (upErr) { console.error("application update failed:", upErr); return json({ error: "Failed to save match" }, 500); }

    return json({ match_score, ...match_notes });
  } catch (e) {
    console.error("match-job error:", e);
    return json({ error: "Internal error" }, 500);
  }
});

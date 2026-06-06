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
      _bucket: "roadmap", _max: 12, _window_seconds: 86400,
    });
    if (rlErr) console.error("rate-limit rpc error:", rlErr);
    else if (allowed === false) return json({ error: "Daily limit reached. Try again tomorrow." }, 429);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    const { data: cp } = await userClient
      .from("career_profile").select("target_role, seniority, skills").maybeSingle();
    const targetRole = cp?.target_role || "the candidate's target role";
    const skills: string[] = Array.isArray(cp?.skills)
      // deno-lint-ignore no-explicit-any
      ? (cp!.skills as any[]).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean) : [];

    let missing: string[] = [];
    try {
      const { data: r } = await userClient
        .from("resumes").select("insights").not("insights", "is", null)
        .order("analyzed_at", { ascending: false }).limit(1).maybeSingle();
      // deno-lint-ignore no-explicit-any
      const kc = (r?.insights as any)?.keyword_coverage;
      if (Array.isArray(kc?.missing)) missing = kc.missing;
    } catch { /* ignore */ }

    const system =
      `You are an expert career mentor. Build a focused, sequenced learning roadmap that takes the candidate ` +
      `to job-ready for "${targetRole}"${cp?.seniority ? ` (stage: ${cp.seniority})` : ""}. ` +
      `Return ONLY JSON: { "title": "...", "milestones": [ { "title": "...", "description": "<1-2 sentences: what to learn/do and why it matters>", "resource_url": "<a real, well-known resource URL, or empty string>", "estimated_hours": <integer> } ] } ` +
      `with 6-8 milestones ordered foundational → advanced. Prioritise closing the candidate's gaps. Be specific and practical.`;
    const userMsg =
      `Target role: ${targetRole}\nCurrent skills: ${skills.join(", ") || "(none listed)"}\n` +
      `Gaps / missing keywords from résumé: ${missing.join(", ") || "(unknown)"}\n\nReturn the roadmap JSON.`;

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
    const milestones = Array.isArray(parsed?.milestones) ? parsed.milestones : [];
    if (!milestones.length) return json({ error: "Could not generate a roadmap. Please try again." }, 502);
    const title = String(parsed?.title || `Roadmap to ${targetRole}`).slice(0, 200);

    const { data: rm, error: rmErr } = await userClient
      .from("roadmaps").insert({ user_id: user.id, target_role: cp?.target_role ?? null, title }).select("id").single();
    if (rmErr) throw rmErr;

    // deno-lint-ignore no-explicit-any
    const rows = milestones.slice(0, 10).map((m: any, i: number) => ({
      roadmap_id: rm.id,
      user_id: user.id,
      title: String(m?.title ?? "").slice(0, 300),
      description: m?.description ? String(m.description).slice(0, 800) : null,
      resource_url: m?.resource_url ? String(m.resource_url).slice(0, 500) : null,
      estimated_hours: Number.isFinite(Number(m?.estimated_hours)) ? Math.round(Number(m.estimated_hours)) : null,
      order_index: i,
      status: "todo",
    // deno-lint-ignore no-explicit-any
    })).filter((r: any) => r.title);
    if (rows.length) await userClient.from("roadmap_milestones").insert(rows);

    return json({ roadmapId: rm.id });
  } catch (e) {
    console.error("generate-roadmap error:", e);
    return json({ error: "Internal error" }, 500);
  }
});

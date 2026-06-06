import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "https://esm.sh/unpdf@0.12.1";
import { corsHeaders } from "../_shared/cors.ts";
import { AI_GATEWAY_URL, ANALYSIS_MODEL } from "../_shared/ai.ts";

const ANALYSIS_SYSTEM = `You are an expert resume reviewer and ATS (Applicant Tracking System) analyst.
Analyze the resume the user provides and return a rigorous, actionable assessment.

Return ONLY a single valid JSON object (no markdown, no prose around it) with EXACTLY this shape:
{
  "ats_score": <integer 0-100, how well this resume would perform in ATS + recruiter screening>,
  "summary": "<2-3 sentence overall assessment>",
  "skills": ["<concrete skills the candidate clearly has, normalized — e.g. Python, React, SQL, Project Management>"],
  "strengths": ["<short bullet>", ...],
  "weaknesses": ["<short, specific area to improve>", ...],
  "sections": [
    { "name": "Impact & Achievements", "score": <0-100>, "feedback": "<one sentence>" },
    { "name": "Clarity & Formatting", "score": <0-100>, "feedback": "<one sentence>" },
    { "name": "Keyword Coverage", "score": <0-100>, "feedback": "<one sentence>" },
    { "name": "Quantified Results", "score": <0-100>, "feedback": "<one sentence>" }
  ],
  "keyword_coverage": { "matched": ["..."], "missing": ["..."] },
  "suggestions": [
    { "original": "<a weak line from the resume>", "improved": "<a stronger rewrite>", "reason": "<why it's better>" }
  ]
}

Rules:
- Be specific and honest; never invent experience the resume does not contain.
- Provide 3-6 concrete rewrite suggestions using real lines from the resume.
- If a target job description is provided, score keyword_coverage against it; otherwise infer common keywords for the candidate's apparent field and leave "matched"/"missing" best-effort.`;

// deno-lint-ignore no-explicit-any
function safeParse(s: string): any | null {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch { /* fall through */ }
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a !== -1 && b !== -1 && b > a) {
    try {
      return JSON.parse(s.slice(a, b + 1));
    } catch { /* give up */ }
  }
  return null;
}

function clampScore(n: unknown): number | null {
  const v = Number(n);
  if (!Number.isFinite(v)) return null;
  return Math.max(0, Math.min(100, Math.round(v)));
}

serve(async (req) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeaders(origin);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }

  try {
    // --- Auth ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    // --- Rate limit (analysis is expensive: cap per day) ---
    const { data: allowed, error: rlErr } = await userClient.rpc("check_rate_limit", {
      _bucket: "analyze_resume",
      _max: 15,
      _window_seconds: 86400,
    });
    if (rlErr) {
      console.error("rate-limit rpc error:", rlErr);
    } else if (allowed === false) {
      return json({ error: "Daily analysis limit reached. Try again tomorrow." }, 429);
    }

    const { resumeId, jobDescription } = await req.json();
    if (!resumeId) return json({ error: "Missing resumeId" }, 400);

    // RLS ensures the user can only read their own resume row.
    const { data: resume, error: rErr } = await userClient
      .from("resumes")
      .select("*")
      .eq("id", resumeId)
      .maybeSingle();
    if (rErr || !resume) return json({ error: "Resume not found" }, 404);

    if (resume.file_type !== "application/pdf") {
      return json(
        { error: "Only PDF resumes can be analyzed right now. Please upload a PDF." },
        422,
      );
    }

    // --- Download + extract text (RLS-scoped storage read) ---
    const { data: fileData, error: dlErr } = await userClient.storage
      .from("resumes")
      .download(resume.file_path);
    if (dlErr || !fileData) return json({ error: "Could not read the resume file" }, 422);

    let text = "";
    try {
      const buf = new Uint8Array(await fileData.arrayBuffer());
      const pdf = await getDocumentProxy(buf);
      const res = await extractText(pdf, { mergePages: true });
      text = (typeof res.text === "string" ? res.text : (res.text || []).join("\n")).trim();
    } catch (e) {
      console.error("pdf extract failed:", e);
      return json(
        { error: "We couldn't read this PDF. It may be scanned or image-based." },
        422,
      );
    }
    if (text.length < 50) {
      return json({ error: "We couldn't extract enough text from this resume." }, 422);
    }
    if (text.length > 24000) text = text.slice(0, 24000);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    const userPrompt =
      `Analyze the following resume${jobDescription ? " against the target job description" : ""}.\n\n` +
      `=== RESUME ===\n${text}\n` +
      (jobDescription
        ? `\n=== TARGET JOB DESCRIPTION ===\n${String(jobDescription).slice(0, 6000)}\n`
        : "") +
      `\nReturn ONLY the JSON object described in the system prompt.`;

    const aiResp = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GEMINI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: ANALYSIS_MODEL,
        messages: [
          { role: "system", content: ANALYSIS_SYSTEM },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
        stream: false,
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI gateway error:", aiResp.status, t);
      if (aiResp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
      if (aiResp.status === 402) return json({ error: "Payment required" }, 402);
      return json({ error: "AI service error" }, 500);
    }

    const aiJson = await aiResp.json();
    const content = aiJson?.choices?.[0]?.message?.content ?? "";
    const insights = safeParse(content);
    if (!insights) {
      return json({ error: "Analysis failed to produce valid output. Please try again." }, 502);
    }
    const ats = clampScore(insights.ats_score);

    // Write results with the service role: resumes has no user UPDATE policy,
    // so AI-generated insights/score cannot be forged by the client.
    const serviceClient = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false },
    });
    const { error: upErr } = await serviceClient
      .from("resumes")
      .update({ insights, ats_score: ats, analyzed_at: new Date().toISOString() })
      .eq("id", resumeId)
      .eq("user_id", user.id);
    if (upErr) {
      console.error("resume update failed:", upErr);
      return json({ error: "Failed to save analysis" }, 500);
    }

    // Enrich the Career Graph: merge résumé-extracted skills into career_profile
    // (best-effort — never fail the analysis on this). Uses the user client, since
    // users can update their own career_profile under RLS.
    try {
      const extracted: string[] = Array.isArray(insights.skills)
        ? insights.skills.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      if (extracted.length) {
        const { data: cp } = await userClient
          .from("career_profile").select("skills").maybeSingle();
        const existing: string[] = Array.isArray(cp?.skills)
          // deno-lint-ignore no-explicit-any
          ? (cp!.skills as any[]).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean)
          : [];
        const seen = new Set(existing.map((s) => s.toLowerCase()));
        const merged = [...existing];
        for (const s of extracted) {
          if (!seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); merged.push(s); }
        }
        await userClient
          .from("career_profile")
          .upsert({ user_id: user.id, skills: merged.slice(0, 40).map((name) => ({ name })) }, { onConflict: "user_id" });
      }
    } catch (e) {
      console.error("skill enrichment failed:", e);
    }

    return json({ insights, ats_score: ats });
  } catch (e) {
    console.error("analyze-resume error:", e);
    return json({ error: "Internal error" }, 500);
  }
});

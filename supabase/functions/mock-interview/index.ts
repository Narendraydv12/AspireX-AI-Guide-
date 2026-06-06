import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { AI_GATEWAY_URL, ANALYSIS_MODEL } from "../_shared/ai.ts";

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

async function callGateway(key: string, system: string, user: string) {
  const resp = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ANALYSIS_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      stream: false,
    }),
  });
  return resp;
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
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) return json({ error: "Unauthorized" }, 401);

    // --- Rate limit (an interview is ~11 calls; cap the daily total) ---
    const { data: allowed, error: rlErr } = await userClient.rpc("check_rate_limit", {
      _bucket: "mock_interview",
      _max: 80,
      _window_seconds: 86400,
    });
    if (rlErr) {
      console.error("rate-limit rpc error:", rlErr);
    } else if (allowed === false) {
      return json({ error: "Daily interview limit reached. Try again tomorrow." }, 429);
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    const body = await req.json();
    const action = body?.action as string;
    const role = String(body?.role ?? "").slice(0, 200) || "the target role";
    const jobDescription = String(body?.jobDescription ?? "").slice(0, 8000).trim();
    const company = String(body?.company ?? "").slice(0, 200).trim();
    const focus = String(body?.focus ?? "").slice(0, 60).trim();

    if (action === "question") {
      const index = Number(body?.index ?? 0);
      const asked: string[] = Array.isArray(body?.askedQuestions)
        ? body.askedQuestions.slice(0, 20)
        : [];

      // Light grounding from the Career Graph.
      let ctx = "";
      try {
        const { data: cp } = await userClient
          .from("career_profile")
          .select("seniority, skills")
          .maybeSingle();
        if (cp?.seniority) ctx += ` Candidate stage: ${cp.seniority}.`;
        if (Array.isArray(cp?.skills) && cp.skills.length) {
          // deno-lint-ignore no-explicit-any
          const names = cp.skills.map((s: any) => (typeof s === "string" ? s : s?.name)).filter(Boolean);
          if (names.length) ctx += ` Candidate skills: ${names.slice(0, 10).join(", ")}.`;
        }
      } catch { /* ignore */ }

      const jdBlock = jobDescription
        ? `\n\nThe candidate is interviewing for THIS specific job${company ? ` at ${company}` : ""}. Derive your questions directly from it — probe the exact skills, responsibilities, technologies, and qualifications it lists:\n"""\n${jobDescription}\n"""`
        : "";
      const focusLine = focus ? ` Bias the mix toward ${focus} questions.` : "";
      const system =
        `You are a professional interviewer conducting a mock interview for "${role}"${company ? ` at ${company}` : ""}.${ctx}${jdBlock} ` +
        (jobDescription
          ? `Ask ONE focused, realistic question at a time, drawn from the job description above (mix behavioral and technical as the JD warrants).`
          : `Ask ONE focused, realistic question at a time, mixing behavioral (STAR-style) and role-relevant technical questions.`) +
        `${focusLine} Keep each question to 1-2 sentences. Return ONLY JSON: { "question": "...", "type": "behavioral" | "technical" }.`;
      const userMsg =
        `This is question #${index + 1}. Do NOT repeat any of these already-asked questions:\n` +
        (asked.length ? asked.map((q, i) => `${i + 1}. ${q}`).join("\n") : "(none yet)") +
        `\nReturn the next question as JSON.`;

      const resp = await callGateway(GEMINI_API_KEY, system, userMsg);
      if (!resp.ok) {
        if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
        if (resp.status === 402) return json({ error: "Payment required" }, 402);
        return json({ error: "AI service error" }, 500);
      }
      const data = await resp.json();
      const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
      if (!parsed?.question) return json({ error: "Could not generate a question." }, 502);
      return json({ question: String(parsed.question), type: parsed.type ?? "behavioral" });
    }

    if (action === "score") {
      const question = String(body?.question ?? "").slice(0, 2000);
      const answer = String(body?.answer ?? "").slice(0, 6000);
      if (!question || !answer) return json({ error: "Missing question or answer" }, 400);

      const system =
        `You are an expert interview coach scoring a candidate's answer for a "${role}" role. ` +
        `Be specific and constructive. Return ONLY JSON with this exact shape: ` +
        `{ "score": <0-100>, "star": { "situation": <0-100>, "task": <0-100>, "action": <0-100>, "result": <0-100> }, ` +
        `"strengths": ["..."], "improvements": ["..."], "model_answer": "<a concise, strong example answer>" }. ` +
        `For technical questions where STAR doesn't apply, set star sub-scores to reflect structure/clarity/correctness/impact respectively.`;
      const jdCtx = jobDescription
        ? `TARGET JOB DESCRIPTION (judge how well the answer fits this role's needs):\n${jobDescription.slice(0, 2000)}\n\n`
        : "";
      const userMsg = `${jdCtx}QUESTION:\n${question}\n\nCANDIDATE ANSWER:\n${answer}\n\nReturn the scored feedback as JSON.`;

      const resp = await callGateway(GEMINI_API_KEY, system, userMsg);
      if (!resp.ok) {
        if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
        if (resp.status === 402) return json({ error: "Payment required" }, 402);
        return json({ error: "AI service error" }, 500);
      }
      const data = await resp.json();
      const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
      if (!parsed) return json({ error: "Could not score this answer." }, 502);
      const score = Number(parsed.score);
      parsed.score = Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : null;
      return json(parsed);
    }

    if (action === "finalize") {
      const turns: { question: string; score: number }[] = Array.isArray(body?.turns) ? body.turns : [];
      const lines = turns
        .map((t, i) => `Q${i + 1} (score ${t.score ?? "?"}): ${String(t.question).slice(0, 200)}`)
        .join("\n");

      const system =
        `You are an interview coach writing a brief, encouraging-but-honest summary of a candidate's mock interview for a "${role}" role. ` +
        `2-4 sentences. Highlight the strongest area and the single most important thing to improve. Return ONLY JSON: { "summary": "..." }.`;
      const userMsg = `Per-question results:\n${lines || "(no answers)"}\n\nReturn the summary as JSON.`;

      const resp = await callGateway(GEMINI_API_KEY, system, userMsg);
      if (!resp.ok) {
        if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
        if (resp.status === 402) return json({ error: "Payment required" }, 402);
        return json({ error: "AI service error" }, 500);
      }
      const data = await resp.json();
      const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
      return json({ summary: parsed?.summary ?? "Great effort — keep practicing to sharpen your answers." });
    }

    // Generate ALL questions in one call (no per-question round trip).
    if (action === "questions") {
      const count = Math.max(1, Math.min(12, Number(body?.count ?? 5)));

      let ctx = "";
      try {
        const { data: cp } = await userClient
          .from("career_profile").select("seniority, skills").maybeSingle();
        if (cp?.seniority) ctx += ` Candidate stage: ${cp.seniority}.`;
        if (Array.isArray(cp?.skills) && cp.skills.length) {
          // deno-lint-ignore no-explicit-any
          const names = cp.skills.map((s: any) => (typeof s === "string" ? s : s?.name)).filter(Boolean);
          if (names.length) ctx += ` Candidate skills: ${names.slice(0, 10).join(", ")}.`;
        }
      } catch { /* ignore */ }

      const jdBlock = jobDescription
        ? `\n\nThe candidate is interviewing for THIS specific job${company ? ` at ${company}` : ""}. Derive the questions directly from it — target the exact skills, responsibilities, technologies, and qualifications it lists:\n"""\n${jobDescription}\n"""`
        : "";
      const focusLine = focus ? ` Bias the mix toward ${focus} questions.` : "";
      const system =
        `You are a professional interviewer planning a mock interview for "${role}"${company ? ` at ${company}` : ""}.${ctx}${jdBlock} ` +
        `Generate exactly ${count} DISTINCT interview questions ` +
        (jobDescription
          ? `drawn directly from the job description above (mix behavioral and technical as it warrants). `
          : `mixing behavioral (STAR-style) and role-relevant technical questions. `) +
        `${focusLine} Order them naturally (a warm-up first, harder ones later). Keep each to 1-2 sentences. ` +
        `Return ONLY JSON: { "questions": [ { "question": "...", "type": "behavioral" | "technical" } ] } with EXACTLY ${count} items.`;
      const userMsg = `Generate the ${count} questions now as JSON.`;

      const resp = await callGateway(GEMINI_API_KEY, system, userMsg);
      if (!resp.ok) {
        if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
        if (resp.status === 402) return json({ error: "Payment required" }, 402);
        return json({ error: "AI service error" }, 500);
      }
      const data = await resp.json();
      const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
      const raw = Array.isArray(parsed?.questions) ? parsed.questions : [];
      // deno-lint-ignore no-explicit-any
      const questions = raw.slice(0, count).map((q: any) => ({
        question: String(q?.question ?? "").trim(),
        type: q?.type === "technical" ? "technical" : "behavioral",
        // deno-lint-ignore no-explicit-any
      })).filter((q: any) => q.question);
      if (!questions.length) return json({ error: "Could not generate questions." }, 502);
      return json({ questions });
    }

    // Score ALL answers in one call (one wait at the end instead of per-answer).
    if (action === "scoreAll") {
      // deno-lint-ignore no-explicit-any
      const qa: { question: string; answer: string }[] = Array.isArray(body?.qa) ? body.qa.slice(0, 12) : [];
      if (!qa.length) return json({ error: "No answers to score" }, 400);

      const jdCtx = jobDescription
        ? `TARGET JOB DESCRIPTION (judge how well each answer fits it):\n${jobDescription.slice(0, 2000)}\n\n`
        : "";
      const system =
        `You are an expert interview coach scoring a full mock interview for a "${role}" role. Score EACH answer. ` +
        `Return ONLY JSON with this exact shape: { "overall": <0-100>, ` +
        `"summary": "<2-4 sentence honest summary: strongest area + the single most important thing to improve>", ` +
        `"results": [ { "score": <0-100>, "star": { "situation": <0-100>, "task": <0-100>, "action": <0-100>, "result": <0-100> }, ` +
        `"strengths": ["..."], "improvements": ["..."], "model_answer": "<concise strong example>" } ] } ` +
        `with EXACTLY one result per Q&A, in the same order. For technical questions, use the star sub-scores for structure/clarity/correctness/impact.`;
      const userMsg = jdCtx +
        qa.map((t, i) => `Q${i + 1}: ${String(t.question).slice(0, 1500)}\nA${i + 1}: ${String(t.answer || "(no answer given)").slice(0, 4000)}`).join("\n\n") +
        `\n\nReturn the JSON.`;

      const resp = await callGateway(GEMINI_API_KEY, system, userMsg);
      if (!resp.ok) {
        if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
        if (resp.status === 402) return json({ error: "Payment required" }, 402);
        return json({ error: "AI service error" }, 500);
      }
      const data = await resp.json();
      const parsed = safeParse(data?.choices?.[0]?.message?.content ?? "");
      if (!parsed || !Array.isArray(parsed.results)) return json({ error: "Could not score the interview." }, 502);
      // deno-lint-ignore no-explicit-any
      parsed.results = parsed.results.map((r: any) => {
        const s = Number(r?.score);
        return { ...r, score: Number.isFinite(s) ? Math.max(0, Math.min(100, Math.round(s))) : null };
      });
      // deno-lint-ignore no-explicit-any
      const valid: number[] = parsed.results.map((r: any) => r.score).filter((s: unknown): s is number => typeof s === "number");
      const overallNum = Number(parsed.overall);
      parsed.overall = Number.isFinite(overallNum)
        ? Math.max(0, Math.min(100, Math.round(overallNum)))
        : (valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : 0);
      return json(parsed);
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("mock-interview error:", e);
    return json({ error: "Internal error" }, 500);
  }
});

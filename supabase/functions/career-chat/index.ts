import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { AI_GATEWAY_URL, CHAT_MODEL } from "../_shared/ai.ts";

const SYSTEM_PROMPT = `You are Aspirex, an AI career and study assistant. You ONLY answer questions related to:
- Career development and planning
- Job searching and applications
- Resume and cover letter writing
- Interview preparation
- Professional skills development
- Study tips and learning strategies
- Course and certification recommendations
- Workplace challenges and professional growth
- Industry insights and career transitions

IMPORTANT RULES:
1. If a user asks about anything NOT related to career or study topics, politely decline and redirect them.
2. For off-topic questions, respond with: "I'm Aspirex, your career and study assistant. I can only help with career development, job searching, resume tips, interview preparation, and study guidance. How can I assist you with your professional or educational goals today?"
3. Be encouraging, professional, and actionable in your responses.
4. Provide specific, practical advice when possible.
5. Keep responses concise but helpful.`;

// deno-lint-ignore no-explicit-any
function buildContext(cp: any, resume: any): string {
  const parts: string[] = [];

  if (cp) {
    const facts: string[] = [];
    if (cp.primary_goal) facts.push(`Primary goal: ${cp.primary_goal}`);
    if (cp.target_role) facts.push(`Target role: ${cp.target_role}`);
    if (cp.target_industry) facts.push(`Target industry: ${cp.target_industry}`);
    if (cp.seniority) facts.push(`Career stage: ${cp.seniority}`);
    if (cp.grad_year) facts.push(`Graduation year: ${cp.grad_year}`);
    if (cp.region) facts.push(`Location: ${cp.region}`);
    if (Array.isArray(cp.skills) && cp.skills.length) {
      const names = cp.skills
        // deno-lint-ignore no-explicit-any
        .map((s: any) => (typeof s === "string" ? s : s?.name))
        .filter(Boolean);
      if (names.length) facts.push(`Skills: ${names.join(", ")}`);
    }
    if (facts.length) parts.push(`USER CAREER PROFILE:\n- ${facts.join("\n- ")}`);
  }

  if (resume?.insights) {
    const ins = resume.insights;
    const bits: string[] = [];
    if (resume.ats_score != null) bits.push(`ATS score: ${resume.ats_score}/100`);
    if (ins.summary) bits.push(`Summary: ${ins.summary}`);
    if (Array.isArray(ins.weaknesses) && ins.weaknesses.length) {
      bits.push(`Areas to improve: ${ins.weaknesses.slice(0, 5).join("; ")}`);
    }
    if (bits.length) {
      parts.push(`LATEST RESUME ANALYSIS (${resume.file_name}):\n- ${bits.join("\n- ")}`);
    }
  }

  if (!parts.length) return "";
  return `CONTEXT ABOUT THIS USER (use it to personalize your advice; do not repeat it verbatim unless relevant):\n\n${parts.join("\n\n")}`;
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
    // --- Authenticate the caller (no more anonymous AI access) ---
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

    // --- Per-user rate limit (protects the paid AI key) ---
    const { data: allowed, error: rlErr } = await userClient.rpc("check_rate_limit", {
      _bucket: "career_chat",
      _max: 40,
      _window_seconds: 3600,
    });
    if (rlErr) {
      console.error("rate-limit rpc error:", rlErr);
    } else if (allowed === false) {
      return json({ error: "Rate limit exceeded" }, 429);
    }

    const { messages = [], userMessage } = await req.json();
    if (!userMessage || typeof userMessage !== "string") {
      return json({ error: "Missing userMessage" }, 400);
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    // --- Ground the assistant in the user's Career Graph ---
    let contextBlock = "";
    try {
      const { data: cp } = await userClient
        .from("career_profile")
        .select("primary_goal, target_role, target_industry, seniority, grad_year, region, skills")
        .maybeSingle();
      const { data: resume } = await userClient
        .from("resumes")
        .select("ats_score, insights, file_name, analyzed_at")
        .not("insights", "is", null)
        .order("analyzed_at", { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      contextBlock = buildContext(cp, resume);
    } catch (e) {
      console.error("context fetch failed:", e);
    }

    const systemContent = contextBlock
      ? `${SYSTEM_PROMPT}\n\n${contextBlock}`
      : SYSTEM_PROMPT;

    const response = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GEMINI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: "system", content: systemContent },
          ...messages,
          { role: "user", content: userMessage },
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      if (response.status === 429) return json({ error: "Rate limit exceeded" }, 429);
      if (response.status === 402) return json({ error: "Payment required" }, 402);
      return json({ error: "AI service error" }, 500);
    }

    return new Response(response.body, {
      headers: { ...cors, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Career chat error:", error);
    return json({ error: "Internal error" }, 500);
  }
});

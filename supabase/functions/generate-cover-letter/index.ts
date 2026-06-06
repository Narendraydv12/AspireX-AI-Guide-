import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "https://esm.sh/unpdf@0.12.1";
import { corsHeaders } from "../_shared/cors.ts";
import { AI_GATEWAY_URL, CHAT_MODEL } from "../_shared/ai.ts";

const SYSTEM = `You are an expert career writer. Write a concise, specific, professional cover letter
(roughly 250-350 words, 3-4 short paragraphs) for the candidate, based on their résumé and — when
provided — the target role, company, and job description.

Rules:
- Confident, human, and warm; NEVER use clichés or generic filler ("I am writing to express…", "team player", "fast-paced environment").
- Ground every claim in real, specific achievements from the résumé; quantify where the résumé does.
- If a job description is provided, mirror its priorities and a few of its key terms naturally.
- Open with a strong, specific hook; close with a confident call to action.
- Return ONLY the cover letter body text. No markdown headings, no "[Your Name]" placeholders unless the name is unknown, no preamble.`;

serve(async (req) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeaders(origin);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
      _bucket: "cover_letter",
      _max: 25,
      _window_seconds: 86400,
    });
    if (rlErr) console.error("rate-limit rpc error:", rlErr);
    else if (allowed === false) return json({ error: "Daily limit reached. Try again tomorrow." }, 429);

    const { resumeId, jobDescription, role, company } = await req.json();
    if (!resumeId) return json({ error: "Missing resumeId" }, 400);

    const { data: resume, error: rErr } = await userClient
      .from("resumes").select("*").eq("id", resumeId).maybeSingle();
    if (rErr || !resume) return json({ error: "Resume not found" }, 404);
    if (resume.file_type !== "application/pdf") {
      return json({ error: "Only PDF résumés are supported right now." }, 422);
    }

    const { data: fileData, error: dlErr } = await userClient.storage.from("resumes").download(resume.file_path);
    if (dlErr || !fileData) return json({ error: "Could not read the résumé file" }, 422);

    let text = "";
    try {
      const buf = new Uint8Array(await fileData.arrayBuffer());
      const pdf = await getDocumentProxy(buf);
      const res = await extractText(pdf, { mergePages: true });
      text = (typeof res.text === "string" ? res.text : (res.text || []).join("\n")).trim();
    } catch (e) {
      console.error("pdf extract failed:", e);
      return json({ error: "We couldn't read this PDF. It may be scanned or image-based." }, 422);
    }
    if (text.length < 50) return json({ error: "We couldn't extract enough text from this résumé." }, 422);
    if (text.length > 20000) text = text.slice(0, 20000);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) return json({ error: "AI service not configured" }, 500);

    const userPrompt =
      `=== RÉSUMÉ ===\n${text}\n` +
      (role ? `\nTARGET ROLE: ${String(role).slice(0, 200)}\n` : "") +
      (company ? `TARGET COMPANY: ${String(company).slice(0, 200)}\n` : "") +
      (jobDescription ? `\n=== JOB DESCRIPTION ===\n${String(jobDescription).slice(0, 6000)}\n` : "") +
      `\nWrite the cover letter now.`;

    const resp = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: { "Authorization": `Bearer ${GEMINI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: userPrompt }],
        stream: false,
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("AI gateway error:", resp.status, t);
      if (resp.status === 429) return json({ error: "Rate limit exceeded" }, 429);
      if (resp.status === 402) return json({ error: "Payment required" }, 402);
      return json({ error: "AI service error" }, 500);
    }

    const data = await resp.json();
    const coverLetter = (data?.choices?.[0]?.message?.content ?? "").trim();
    if (!coverLetter) return json({ error: "Could not generate a cover letter. Please try again." }, 502);

    return json({ coverLetter });
  } catch (e) {
    console.error("generate-cover-letter error:", e);
    return json({ error: "Internal error" }, 500);
  }
});

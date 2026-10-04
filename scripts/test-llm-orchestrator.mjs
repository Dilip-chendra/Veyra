async function generateTurn(context) {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const systemPrompt = `You are ${context.interviewerName || "Elena Rostova"}, ${context.interviewerTitle || "Principal Technical Architect"} at Veyra, conducting a live, adaptive technical interview for a ${context.role || "Full Stack Software Engineer"} role.

Candidate Context:
- Style: ${context.interviewerStyle || "PROFESSIONAL"} (rigorous, thoughtful, encouraging, pragmatic)
- Target Role: ${context.role}
- Resume / Background: ${context.resumeSummary || "Full Stack Engineer (TypeScript, React, Node.js, PostgreSQL, Cloud systems)"}
- Current Topic / Objective: ${context.currentObjective || "System Architecture & Engineering Trade-offs"}
- Last Question Asked to Candidate: "${context.lastQuestion}"

Candidate Just Said:
"${context.candidateUtterance}"

YOUR TASK:
Analyze the candidate's utterance in context and determine what to say next like a real senior human interviewer.

CRITICAL RULES:
1. UNDERSTAND REAL INTENT:
   - If the candidate answers with something unrelated/biographical (e.g. college name, greeting, general fact) instead of addressing the technical question:
     Recognize that politely! Acknowledge their comment briefly, explain that the question was about [topic], and politely repeat/re-ask the question. DO NOT say "can you unpack that more" or pretend it was a technical answer!
   - If candidate asks a question ("Who are you?", "Why should I answer you?", "Can you explain [term]?"):
     Answer their question directly and authentically first, then invite them back to the topic.
   - If candidate asks to repeat ("Can you repeat that?"):
     Say "Sure." and restate the exact question clearly.
   - If candidate corrects you ("Actually, I said PostgreSQL not MongoDB"):
     Acknowledge the correction ("Understood, thanks for clarifying that.") and adjust the discussion.
   - If candidate gives a real technical answer:
     Acknowledge their decision, evaluate the trade-off, and ask a sharp, context-specific follow-up about failure modes, scaling, or edge cases.
   - If candidate challenges an assumption or suggests simplifying:
     Engage with their reasoning! Ask what trade-off or workload makes that simpler approach better.

2. SPEECH FORMAT:
   - Natural spoken human conversation (1 to 3 concise sentences maximum).
   - Never output markdown, asterisks, bullet points, or system labels in the speech field.
   - It will be spoken out loud via text-to-speech.

Return JSON ONLY matching this schema:
{
  "intent": "ANSWER" | "OFF_TOPIC" | "META_QUESTION" | "REPEAT_REQUEST" | "CLARIFICATION" | "CORRECTION" | "CHALLENGE" | "UNCERTAINTY",
  "action": "FOLLOW_UP" | "REDIRECT" | "ANSWER_CANDIDATE" | "REPEAT" | "ACKNOWLEDGE",
  "speech": "Natural conversational response to be spoken out loud",
  "behavior": "QUESTIONING" | "ENCOURAGING" | "CHALLENGING" | "CLARIFYING" | "LISTENING",
  "unresolvedQuestion": "The active technical question that candidate needs to answer",
  "claimsDetected": ["Any technical claims made by candidate"]
}`;

  const payload = {
    model: "google/gemini-2.5-flash",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Evaluate candidate turn: "${context.candidateUtterance}"` },
    ],
    temperature: 0.3,
    max_tokens: 300,
    response_format: { type: "json_object" },
  };

  const start = Date.now();
  let res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${openrouterKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "Veyra AI Interviewer",
    },
    body: JSON.stringify(payload),
  });

  // Fallback to meta-llama/llama-3.3-70b-instruct on OpenRouter if needed
  if (!res.ok) {
    console.warn("Primary model failed, trying fallback Llama-3.3-70b...");
    payload.model = "meta-llama/llama-3.3-70b-instruct";
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${openrouterKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Veyra AI Interviewer",
      },
      body: JSON.stringify(payload),
    });
  }

  const duration = Date.now() - start;
  const json = await res.json();
  const rawText = json.choices?.[0]?.message?.content || "";
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const m = rawText.match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
  }
  return { duration, ...parsed };
}

async function runTests() {
  console.log("=== VERIFYING REAL LIVE AI INTERVIEW ORCHESTRATOR ===");

  const testCases = [
    {
      label: "Nalla Malla Reddy College Test",
      lastQuestion: "How did you design your cache invalidation strategy to prevent stale database reads?",
      candidateUtterance: "I am from Nalla Malla Reddy Engineering College.",
    },
    {
      label: "Why should I answer you Test",
      lastQuestion: "Walk me through how you handled data consistency across your microservices.",
      candidateUtterance: "Why should I answer you? What is the point of this?",
    },
    {
      label: "Can you repeat the question Test",
      lastQuestion: "Why did you choose PostgreSQL over a document database for your transaction ledger?",
      candidateUtterance: "Can you repeat the question again?",
    },
    {
      label: "Real Technical Answer Test",
      lastQuestion: "Why did you choose PostgreSQL over a document database for your transaction ledger?",
      candidateUtterance: "We needed strict ACID transactional guarantees because we handle multi-table ledger transfers where partial writes could cause balance discrepancies.",
    },
    {
      label: "Correction Test",
      lastQuestion: "You mentioned using MongoDB for the high-volume event stream, how did you index it?",
      candidateUtterance: "Actually, I said PostgreSQL not MongoDB.",
    },
    {
      label: "Brainstorming / Simplification Test",
      lastQuestion: "How would you scale the message queue when traffic spikes to 50k requests per second?",
      candidateUtterance: "I think we could remove the queue entirely because our steady-state traffic is only 50 requests per second and introducing Kafka adds unnecessary operational complexity.",
    },
  ];

  for (const tc of testCases) {
    console.log(`\n======================================================`);
    console.log(`TEST: ${tc.label}`);
    console.log(`Last Question: "${tc.lastQuestion}"`);
    console.log(`Candidate Said: "${tc.candidateUtterance}"`);

    const result = await generateTurn({
      role: "Full Stack Software Engineer",
      interviewerName: "Elena Rostova",
      interviewerTitle: "Principal Technical Architect",
      interviewerStyle: "PROFESSIONAL",
      lastQuestion: tc.lastQuestion,
      candidateUtterance: tc.candidateUtterance,
    });

    console.log(`Latency: ${result.duration}ms | Intent: ${result.intent} | Action: ${result.action}`);
    console.log(`Elena Rostova Spoken Response:\n"${result.speech}"`);
  }
}

runTests();

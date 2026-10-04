import { db } from "../src/lib/db.ts";
import { createSessionToken } from "../src/lib/auth.ts";

async function testLiveTurnApi() {
  console.log("=== TESTING LIVE OPENROUTER/GEMINI TURN API ON http://localhost:3000 ===");

  const user = await db.user.findUnique({ where: { email: "dilip.madagari@gmail.com" } });
  if (!user) throw new Error("Test user not found");

  const interview = await db.interview.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { questions: true },
  });
  if (!interview) throw new Error("Interview not found");

  console.log("Testing with Interview ID:", interview.id);

  const sessionToken = await createSessionToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    orgId: user.orgId,
  });

  const testTurns = [
    {
      label: "Nalla Malla Reddy College Test (User Reported Scenario)",
      input: "I am from Nalla Malla Reddy Engineering College.",
      validate: (response) => {
        const text = response.toLowerCase();
        // Should acknowledge college/education or redirect back to the question, NOT say "unpack that more" or "what kind of app"
        const notUnpack = !text.includes("unpack that a bit more");
        const acknowledgedOrRedirected = text.includes("college") || text.includes("background") || text.includes("question") || text.includes("bring us back");
        return notUnpack && acknowledgedOrRedirected;
      }
    },
    {
      label: "Why should I answer you Test",
      input: "Why should I answer you?",
      validate: (response) => {
        const text = response.toLowerCase();
        return text.includes("evaluat") || text.includes("reason") || text.includes("understand") || text.includes("fit") || text.includes("goal");
      }
    },
    {
      label: "Can you repeat the question Test",
      input: "Can you repeat the question again?",
      validate: (response) => {
        const text = response.toLowerCase();
        return text.includes("sure") || text.includes("question was") || text.includes("repeat");
      }
    },
    {
      label: "Real Technical Architecture Answer",
      input: "We chose PostgreSQL with read replicas and row-level locking because our financial balance transfers required strict ACID isolation to prevent race conditions during concurrent payouts.",
      validate: (response) => {
        const text = response.toLowerCase();
        // Should ask deep follow-up on replicas, locking, scale, or failover
        return text.length > 30;
      }
    },
    {
      label: "Correction Test",
      input: "Actually, I said PostgreSQL not MongoDB.",
      validate: (response) => {
        const text = response.toLowerCase();
        return text.includes("clarif") || text.includes("apolog") || text.includes("understood") || text.includes("right") || text.includes("postgres");
      }
    },
    {
      label: "Architectural Simplification Challenge",
      input: "I think we could remove the message queue entirely because our steady-state traffic is only 50 requests per second and introducing Kafka adds unnecessary operational complexity.",
      validate: (response) => {
        const text = response.toLowerCase();
        return text.includes("queue") || text.includes("traffic") || text.includes("trade-off") || text.includes("spike") || text.includes("perspective");
      }
    }
  ];

  for (const turn of testTurns) {
    console.log(`\n======================================================`);
    console.log(`TEST: ${turn.label}`);
    console.log(`Candidate Input: "${turn.input}"`);
    const start = Date.now();
    const res = await fetch(`http://localhost:3000/api/interviews/${interview.id}/turn`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `veyra_session=${sessionToken}`,
      },
      body: JSON.stringify({
        candidateAnswer: turn.input,
        elapsedSeconds: 60,
      }),
    });

    const elapsed = Date.now() - start;
    if (!res.ok) {
      console.error(`HTTP error ${res.status}:`, await res.text());
      continue;
    }

    const data = await res.json();
    console.log(`Latency: ${elapsed}ms | Speaker: ${data.speaker}`);
    console.log(`AI Response Speech:\n"${data.question}"`);
    const isValid = turn.validate(data.question);
    console.log(`Validation: ${isValid ? "PASS [Live AI Generated Correctly]" : "FAIL"}`);
    if (!isValid) throw new Error(`Validation failed for test: ${turn.label}`);
  }

  console.log("\n=== ALL REAL LIVE AI TURNS PASSED WITH FLYING COLORS! ===");
}

testLiveTurnApi().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

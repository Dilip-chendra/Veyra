import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const p = new PrismaClient();

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "veyra_jwt_auth_secret_key_production_grade_32_chars"
);

async function testTurnLatency() {
  const user = await p.user.findFirst({
    where: { email: "dilip.madagari@gmail.com" },
  });

  if (!user) {
    console.error("User not found!");
    return;
  }

  // Create JWT token for this user
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: "CANDIDATE",
    orgId: null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);

  const interview = await p.interview.findFirst({
    where: { userId: user.id, status: "IN_PROGRESS" },
  });

  if (!interview) {
    console.error("No IN_PROGRESS interview found!");
    return;
  }

  console.log(`\nTesting Turn API for Interview ID: ${interview.id}`);

  const prompts = [
    "Who are you?",
    "Can you explain yourself?",
    "Why should I answer?",
    "I used Redis for caching API responses with a 5-minute TTL to reduce PostgreSQL load.",
  ];

  for (const prompt of prompts) {
    console.log(`\nCandidate: "${prompt}"`);
    const t0 = performance.now();
    const res = await fetch(`http://localhost:3000/api/interviews/${interview.id}/turn`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `veyra_session=${token}`,
      },
      body: JSON.stringify({
        candidateAnswer: prompt,
        elapsedSeconds: 60,
      }),
    });

    const elapsed = Math.round(performance.now() - t0);
    const data = await res.json();
    console.log(`Status: ${res.status} | Latency: ${elapsed}ms`);
    console.log(`Veyra (${data.speaker || "Elena"}): "${data.question}"`);
    console.log(`Objective: ${data.objective} | Difficulty: ${data.difficulty}`);
  }
}

testTurnLatency()
  .then(() => p.$disconnect())
  .catch((e) => {
    console.error(e);
    p.$disconnect();
  });

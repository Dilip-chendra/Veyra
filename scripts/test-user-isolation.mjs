import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const p = new PrismaClient();

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "veyra_jwt_auth_secret_key_production_grade_32_chars"
);

async function testUserIsolation() {
  console.log("=== USER ISOLATION & AUTHORIZATION TEST ===");

  // Find User A (Dilip)
  const userA = await p.user.findFirst({ where: { email: "dilip.madagari@gmail.com" } });
  if (!userA) throw new Error("User A not found");

  // Create or find a separate User B
  let userB = await p.user.findFirst({ where: { email: "isolation_test_user_b@gmail.com" } });
  if (!userB) {
    userB = await p.user.create({
      data: {
        email: "isolation_test_user_b@gmail.com",
        name: "Test User B",
        passwordHash: "dummy_hashed_pw",
        role: "CANDIDATE",
      },
    });
  }

  // Find an interview belonging to User A
  const interviewA = await p.interview.findFirst({ where: { userId: userA.id } });
  if (!interviewA) throw new Error("No interview for User A");

  console.log(`User A ID: ${userA.id}, Interview ID: ${interviewA.id}`);
  console.log(`User B ID: ${userB.id}`);

  // Create Token for User B
  const tokenB = await new SignJWT({
    userId: userB.id,
    email: userB.email,
    name: userB.name,
    role: "CANDIDATE",
    orgId: null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(JWT_SECRET);

  const cookieHeaderB = `veyra_session=${tokenB}`;

  // 1. User B tries to fetch User A's interview report data
  const res1 = await fetch(`http://localhost:3000/api/interviews/${interviewA.id}/report-data`, {
    headers: { Cookie: cookieHeaderB },
  });
  console.log(`1. User B accessing User A report: HTTP ${res1.status} (Expected 403)`);

  // 2. User B tries to submit turn on User A's interview
  const res2 = await fetch(`http://localhost:3000/api/interviews/${interviewA.id}/turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeaderB },
    body: JSON.stringify({ candidateAnswer: "Hacking turn", elapsedSeconds: 10 }),
  });
  console.log(`2. User B submitting turn on User A interview: HTTP ${res2.status} (Expected 403)`);

  // 3. User B tries to complete User A's interview
  const res3 = await fetch(`http://localhost:3000/api/interviews/${interviewA.id}/complete`, {
    method: "POST",
    headers: { Cookie: cookieHeaderB },
  });
  console.log(`3. User B completing User A interview: HTTP ${res3.status} (Expected 403)`);

  // 4. User B lists interviews
  const res4 = await fetch(`http://localhost:3000/api/interviews/list`, {
    headers: { Cookie: cookieHeaderB },
  });
  const data4 = await res4.json();
  const seesUserAInterviews = data4.interviews?.some((i) => i.id === interviewA.id);
  console.log(`4. User B listing interviews: sees ${data4.interviews?.length} sessions. Sees User A's? ${seesUserAInterviews} (Expected false)`);

  // Cleanup User B
  await p.user.delete({ where: { id: userB.id } });
  console.log("Cleaned up test User B.");

  const allPassed = res1.status === 403 && res2.status === 403 && res3.status === 403 && !seesUserAInterviews;
  console.log(`\nISOLATION RESULT: ${allPassed ? "PASS" : "FAIL"}`);
}

testUserIsolation()
  .then(() => p.$disconnect())
  .catch((e) => {
    console.error(e);
    p.$disconnect();
    process.exit(1);
  });

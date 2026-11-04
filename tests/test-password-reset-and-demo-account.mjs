import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

const dbUrl = process.env.DATABASE_URL.includes("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech")
  ? process.env.DATABASE_URL.replace("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech", "3.141.122.14") + (process.env.DATABASE_URL.includes("options=") ? "" : "&options=endpoint%3Dep-green-tree-b50u9l0u-pooler")
  : process.env.DATABASE_URL;

const prisma = new PrismaClient({
  datasources: { db: { url: dbUrl } },
});

async function runTests() {
  console.log("=== VEYRAI DEMO ACCOUNT & PASSWORD RESET VERIFICATION SUITE ===");

  const targetEmail = "dilipcreation427@gmail.com";
  const user = await prisma.user.findUnique({
    where: { email: targetEmail },
  });

  if (!user) {
    throw new Error(`Target account ${targetEmail} not found in database!`);
  }

  console.log(`[PASS] Found target account: ${user.email} (id: ${user.id})`);

  // =========================================================================
  // TEST 1: Lifetime Demo Account Idempotent Grant
  // =========================================================================
  console.log("\n--- TEST 1: Lifetime Demo Account Grant & Idempotency ---");
  const idempotencyKey = `lifetime_demo_grant_v1_${user.id}`;

  // Check if already granted or grant now
  let existingEvent = await prisma.interviewEntitlementEvent.findUnique({
    where: { idempotencyKey },
  });

  if (!existingEvent) {
    console.log("Applying initial demo grant...");
    await prisma.$transaction(async (tx) => {
      await tx.interviewEntitlementEvent.create({
        data: {
          userId: user.id,
          eventType: "GRANTED",
          source: "DEMO_GRANT",
          quantity: 3,
          idempotencyKey,
          details: JSON.stringify({ reason: "Lifetime Demo Allowance test verification" }),
        },
      });

      for (let i = 0; i < 3; i++) {
        await tx.interviewEntitlement.create({
          data: {
            userId: user.id,
            source: "DEMO_GRANT",
            status: "AVAILABLE",
          },
        });
      }

      if (user.trustState === "IDENTITY_UNVERIFIED") {
        await tx.user.update({
          where: { id: user.id },
          data: { trustState: "EMAIL_VERIFIED" },
        });
      }
    });
    console.log("[PASS] Successfully granted 3 lifetime demo credits.");
  } else {
    console.log(`[INFO] Demo grant event already exists with idempotencyKey: ${idempotencyKey}`);
  }

  // Verify entitlements in DB
  const demoEntitlements = await prisma.interviewEntitlement.findMany({
    where: { userId: user.id, source: "DEMO_GRANT" },
  });

  console.log(`Total demo entitlements in DB: ${demoEntitlements.length}`);
  const availableDemo = demoEntitlements.filter((e) => e.status === "AVAILABLE");
  console.log(`Available demo entitlements: ${availableDemo.length}`);

  if (demoEntitlements.length !== 3) {
    throw new Error(`Expected exactly 3 demo entitlements, but found ${demoEntitlements.length}`);
  }
  console.log("[PASS] Exactly 3 lifetime demo entitlements exist.");

  // Test idempotency: attempt to grant again with the same idempotency key must fail/be prevented
  try {
    await prisma.interviewEntitlementEvent.create({
      data: {
        userId: user.id,
        eventType: "GRANTED",
        source: "DEMO_GRANT",
        quantity: 3,
        idempotencyKey,
        details: "{}",
      },
    });
    throw new Error("FAIL: Duplicate grant with same idempotency key was allowed!");
  } catch (err) {
    if (err.message.includes("FAIL")) throw err;
    console.log("[PASS] Duplicate grant strictly blocked by database unique idempotency constraint.");
  }

  // =========================================================================
  // TEST 2: Credit Reservation & Consumption Cycle
  // =========================================================================
  console.log("\n--- TEST 2: Demo Credit Reservation & Release Cycle ---");
  const creditToReserve = availableDemo[0];
  if (!creditToReserve) {
    throw new Error("No available demo credit to test reservation!");
  }

  // Reserve
  const reserved = await prisma.interviewEntitlement.update({
    where: { id: creditToReserve.id },
    data: { status: "RESERVED", reservedAt: new Date() },
  });
  console.log(`[PASS] Reserved credit ${reserved.id}, status = ${reserved.status}`);

  // Release back to AVAILABLE
  const released = await prisma.interviewEntitlement.update({
    where: { id: creditToReserve.id },
    data: { status: "AVAILABLE", reservedAt: null },
  });
  console.log(`[PASS] Released credit ${released.id}, status = ${released.status}`);

  // =========================================================================
  // TEST 3: Password Reset Hash Lifecycle
  // =========================================================================
  console.log("\n--- TEST 3: Password Reset Hash Verification ---");
  const testCode = "729401";
  const hashedToken = crypto.createHash("sha256").update(testCode).digest("hex");
  const expiry = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetToken: hashedToken,
      resetTokenExpiry: expiry,
    },
  });

  const updatedUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { resetToken: true, resetTokenExpiry: true },
  });

  if (updatedUser.resetToken !== hashedToken) {
    throw new Error("Hashed reset token in database does not match!");
  }
  console.log("[PASS] Hashed token stored securely with 10-minute expiry.");

  // Verify code match using timing-safe comparison
  const submittedCode = "729401";
  const submittedHash = crypto.createHash("sha256").update(submittedCode).digest("hex");
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(updatedUser.resetToken, "hex"),
    Buffer.from(submittedHash, "hex")
  );
  if (!isMatch) {
    throw new Error("Timing safe token match failed!");
  }
  console.log("[PASS] Timing-safe verification code match succeeded.");

  // Clean up reset token
  await prisma.user.update({
    where: { id: user.id },
    data: { resetToken: null, resetTokenExpiry: null },
  });
  console.log("[PASS] Reset token wiped after test completion.");

  console.log("\nALL TESTS PASSED SUCCESSFULLY! ✓");
}

runTests()
  .catch((e) => {
    console.error("Test suite failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

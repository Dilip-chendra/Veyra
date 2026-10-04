import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEmail, hashPassword, verifyPassword, createSessionToken, verifySessionToken, setSessionCookie, clearSessionCookie } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";

test("Veyra AI — AUTHENTICATION PERSISTENCE & CREDENTIAL NORMALIZATION SUITE", async (t) => {
  await t.test("1. Email Normalization Engine", () => {
    assert.equal(normalizeEmail("  TEST.User@Domain.COM  "), "test.user@domain.com");
    assert.equal(normalizeEmail("dilip.madagari@gmail.com "), "dilip.madagari@gmail.com");
    assert.equal(normalizeEmail("  DILIP.MADAGARI@GMAIL.COM"), "dilip.madagari@gmail.com");
    assert.equal(normalizeEmail(""), "");
    assert.equal(normalizeEmail(null), "");
    assert.equal(normalizeEmail(undefined), "");

    // Normalization is idempotent
    const raw = "  Candidate+Eng@VeyraAI.xyz  ";
    assert.equal(normalizeEmail(normalizeEmail(raw)), normalizeEmail(raw));
  });

  await t.test("2. Secure Password Hashing & Verification", async () => {
    const rawPassword = "P@ssword123!Secure";
    const hashed = await hashPassword(rawPassword);

    assert.ok(hashed.startsWith("$2"), "Password must be hashed with bcrypt");
    assert.notEqual(hashed, rawPassword, "Password must not be stored in plaintext");

    const valid = await verifyPassword(rawPassword, hashed);
    assert.equal(valid, true, "Valid password must verify successfully");

    const invalid = await verifyPassword("WrongPassword123", hashed);
    assert.equal(invalid, false, "Invalid password must be rejected");
  });

  await t.test("3. Session Token JWT Minting & Verification", async () => {
    const sessionPayload = {
      userId: "user_test_persistence_123",
      email: "test_candidate@veyrai.xyz",
      name: "Persistence Candidate",
      role: "CANDIDATE",
      orgId: null,
    };

    const token = await createSessionToken(sessionPayload);
    assert.ok(typeof token === "string" && token.length > 50, "Session token must be a valid JWT string");

    const decoded = await verifySessionToken(token);
    assert.ok(decoded, "Token must be decoded successfully");
    assert.equal(decoded.userId, sessionPayload.userId);
    assert.equal(decoded.email, sessionPayload.email);
    assert.equal(decoded.role, sessionPayload.role);

    // Tampered token must fail
    const tampered = token.slice(0, -6) + "XXXXXX";
    const badSession = await verifySessionToken(tampered);
    assert.equal(badSession, null, "Tampered session token must return null");
  });

  await t.test("4. Session Cookie Policy & Long-Lived Expiration", () => {
    const cookie = setSessionCookie("dummy_jwt_token");
    assert.equal(cookie.name, "veyra_session");
    assert.equal(cookie.value, "dummy_jwt_token");
    assert.equal(cookie.httpOnly, true, "Session cookie must be HttpOnly");
    assert.equal(cookie.sameSite, "lax", "Session cookie must have sameSite: lax");
    assert.equal(cookie.path, "/");
    assert.equal(cookie.maxAge, 7 * 24 * 60 * 60, "Session must persist for 7 days (604800s)");
    assert.ok(cookie.expires instanceof Date, "Session cookie must have explicit expires Date");
    assert.ok(cookie.expires.getTime() > Date.now(), "Expires Date must be in future");

    const clearCookie = clearSessionCookie();
    assert.equal(clearCookie.name, "veyra_session");
    assert.equal(clearCookie.value, "");
    assert.equal(clearCookie.maxAge, 0);
    assert.equal(clearCookie.expires.getTime(), 0);
  });

  await t.test("5. Live Database Persistence & Whitespace-Tolerant Login Cycles", async () => {
    const uniqueSuffix = Date.now();
    const rawEmailWithSpaces = `  Persistent.Candidate.${uniqueSuffix}@VeyraAI.xyz  `;
    const canonicalEmail = normalizeEmail(rawEmailWithSpaces);
    const password = "StrongPermanentPassword123!";

    const passwordHash = await hashPassword(password);

    // 1. Transactional signup
    const user = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: "Persistent Test Candidate",
          email: canonicalEmail,
          passwordHash,
          role: "CANDIDATE",
        },
      });

      await tx.candidateProfile.create({
        data: {
          userId: newUser.id,
          targetRole: "Staff Software Engineer",
          experienceLevel: "Senior",
        },
      });

      return newUser;
    });

    try {
      assert.ok(user.id, "User must be created in PostgreSQL");
      assert.equal(user.email, canonicalEmail, "User email must be persisted in canonical lowercase form");

      // 2. Perform 10 consecutive simulated login cycles with various whitespace inputs (e.g. mobile keyboard trailing space)
      const inputVariations = [
        canonicalEmail,
        rawEmailWithSpaces,
        `${canonicalEmail} `,
        ` ${canonicalEmail}`,
        canonicalEmail.toUpperCase(),
        `  ${canonicalEmail.toUpperCase()}  `,
        canonicalEmail,
        canonicalEmail,
        `${canonicalEmail}  `,
        canonicalEmail,
      ];

      for (let i = 0; i < inputVariations.length; i++) {
        const testInput = inputVariations[i];
        const normalized = normalizeEmail(testInput);

        const foundUser = await db.user.findUnique({ where: { email: normalized } });
        assert.ok(foundUser, `Cycle ${i + 1}: Account must be found for input '${testInput}'`);

        const validPassword = await verifyPassword(password, foundUser.passwordHash);
        assert.equal(validPassword, true, `Cycle ${i + 1}: Password must verify cleanly`);

        const sessionToken = await createSessionToken({
          userId: foundUser.id,
          email: foundUser.email,
          name: foundUser.name,
          role: foundUser.role,
        });

        const verifiedSession = await verifySessionToken(sessionToken);
        assert.equal(verifiedSession?.userId, user.id, `Cycle ${i + 1}: Session token must decode to correct userId`);
      }

      // 3. Verify CandidateProfile was also persisted transactionally
      const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
      assert.ok(profile, "CandidateProfile must exist in PostgreSQL");
      assert.equal(profile.targetRole, "Staff Software Engineer");

    } finally {
      // Cleanup test user
      await db.candidateProfile.deleteMany({ where: { userId: user.id } }).catch(() => {});
      await db.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  });
});

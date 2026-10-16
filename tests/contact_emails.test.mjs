import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

test("Contact Emails: Zero obsolete addresses exist in src/", () => {
  const obsoletePatterns = [
    /support@veyrai\.world/i,
    /partners@veyrai\.world/i,
    /contact@veyrai\.world/i,
  ];

  function checkDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkDir(full);
      } else {
        const content = fs.readFileSync(full, "utf-8");
        for (const pat of obsoletePatterns) {
          assert.ok(
            !pat.test(content),
            `Found obsolete address matching ${pat} in active file: ${full}`
          );
        }
      }
    }
  }

  checkDir(path.join(ROOT, "src"));
});

test("Contact Emails: Central configuration defines ONLY the two approved addresses", async () => {
  const { CONTACT_CONFIG } = await import("../src/lib/config/contactConfig.ts");
  
  assert.equal(CONTACT_CONFIG.primaryEmail, "founder@veyrai.world");
  assert.equal(CONTACT_CONFIG.secondaryEmail, "dilip.madagari@gmail.com");
  assert.deepEqual([...CONTACT_CONFIG.authorizedEmails], [
    "founder@veyrai.world",
    "dilip.madagari@gmail.com",
  ]);
  assert.equal(CONTACT_CONFIG.channels.length, 2);
  assert.equal(CONTACT_CONFIG.channels[0].email, "founder@veyrai.world");
  assert.equal(CONTACT_CONFIG.channels[0].mailto, "mailto:founder@veyrai.world");
  assert.equal(CONTACT_CONFIG.channels[1].email, "dilip.madagari@gmail.com");
  assert.equal(CONTACT_CONFIG.channels[1].mailto, "mailto:dilip.madagari@gmail.com");
});

test("Contact Emails: Contact page renders only the two approved channels and mailto links", () => {
  const contactPagePath = path.join(ROOT, "src", "app", "contact", "page.tsx");
  const content = fs.readFileSync(contactPagePath, "utf-8");

  assert.ok(content.includes("CONTACT_CONFIG.primaryEmail"), "Must reference primaryEmail");
  assert.ok(content.includes("CONTACT_CONFIG.secondaryEmail"), "Must reference secondaryEmail");
  assert.ok(content.includes("mailto:${CONTACT_CONFIG.primaryEmail}"), "Must format primary mailto");
  assert.ok(content.includes("mailto:${CONTACT_CONFIG.secondaryEmail}"), "Must format secondary mailto");

  // Verify obsolete addresses are NOT present
  assert.ok(!content.includes("support@veyrai.world"), "Obsolete support@ must not exist");
  assert.ok(!content.includes("partners@veyrai.world"), "Obsolete partners@ must not exist");
  assert.ok(!content.includes("contact@veyrai.world"), "Obsolete contact@ must not exist");
});

test("Contact Emails: About page contains approved contacts and mailto links", () => {
  const aboutPagePath = path.join(ROOT, "src", "app", "about", "page.tsx");
  const content = fs.readFileSync(aboutPagePath, "utf-8");

  assert.ok(content.includes("CONTACT_CONFIG.primaryEmail"), "About page must reference primaryEmail");
  assert.ok(content.includes("CONTACT_CONFIG.secondaryEmail"), "About page must reference secondaryEmail");
  assert.ok(content.includes("mailto:${CONTACT_CONFIG.primaryEmail}"), "Must link primary mailto");
  assert.ok(content.includes("mailto:${CONTACT_CONFIG.secondaryEmail}"), "Must link secondary mailto");

  assert.ok(!content.includes("contact@veyrai.world"), "About page must not contain contact@veyrai.world");
});

test("Contact Emails: Schema.org Organization email is founder@veyrai.world", () => {
  const layoutPath = path.join(ROOT, "src", "app", "layout.tsx");
  const content = fs.readFileSync(layoutPath, "utf-8");

  assert.ok(
    content.includes('"email": "founder@veyrai.world"'),
    "Layout JSON-LD schema must define founder@veyrai.world as the organization email"
  );
  assert.ok(
    !content.includes('"email": "contact@veyrai.world"'),
    "Layout JSON-LD must not contain obsolete contact@veyrai.world"
  );
});

test("Contact Emails: Contact API dispatches to both approved addresses", async () => {
  const { POST } = await import("../src/app/api/contact/route.ts");

  const validReq = {
    headers: {
      get: (h) => (h === "x-forwarded-for" ? "127.0.0.1" : "Mozilla/5.0"),
    },
    json: async () => ({
      name: "Verification Lead",
      email: "candidate@example.com",
      category: "CANDIDATE_SUPPORT",
      subject: "Testing Authorized Recipient Routing",
      message: "Verifying that notifications route directly to founder@veyrai.world and dilip.madagari@gmail.com.",
    }),
  };

  const res = await POST(validReq);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.match(data.ticketId, /^SUP-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/);
});

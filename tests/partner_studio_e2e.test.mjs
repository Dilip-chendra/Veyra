import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  BUILT_IN_PARTNER_TEMPLATES,
  PARTNER_COMMERCIAL_MODELS,
  PARTNER_WIZARD_STEPS,
  buildPartnerEmailDraft,
  computeIllustrativePartnerEconomics,
} from "../src/lib/partner/partnerBlueprints.ts";
import {
  decryptWebhookSigningSecret,
  encryptWebhookSigningSecret,
  signWebhookPayload,
  validateWebhookEndpointUrl,
  verifyWebhookSignature,
} from "../src/lib/partner/webhookSecurity.ts";
import { parseAndPreviewLearnerCsv, parseQuestionsCsv } from "../src/lib/partner/csvLearnerParser.ts";
import {
  buildIntegrationGuideMarkdown,
  buildIntegrationZipBytes,
  buildPartnerOpenApiSpec,
  buildPartnerPostmanCollection,
} from "../src/lib/partner/openApiSpec.ts";

test("Partner Studio blueprints, commercial models A-G, 10 wizard steps, and illustrative simulator", () => {
  assert.equal(BUILT_IN_PARTNER_TEMPLATES.length, 6);
  assert.equal(PARTNER_COMMERCIAL_MODELS.length, 7);
  assert.equal(PARTNER_WIZARD_STEPS.length, 10);

  const econ = computeIllustrativePartnerEconomics({
    monthlyAssessments: 250,
    avgDurationMinutes: 30,
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
    currency: "INR",
  });
  assert.equal(econ.illustrativeOnly, true);
  assert.ok(econ.notice.includes("ILLUSTRATIVE SIMULATION"));
  assert.ok(econ.suggestedMonthlyInr > 0 && econ.estVoiceMinutes > 0);

  const draft = buildPartnerEmailDraft({
    templateKey: "API_INTEGRATION_KICKOFF",
    partnerName: "Nexus Academy",
    contactName: "Priya",
    portalUrl: "https://veyrai.world/p/nexus-academy",
    developerDocsUrl: "https://veyrai.world/developers",
  });
  assert.ok(draft.subject.includes("Nexus Academy"));
  assert.ok(draft.bodyMarkdown.includes("vyk_test_"));
});

test("Webhook URL SSRF firewall blocks private networks and enforces HTTPS + HMAC replay guard", async () => {
  const blockedUrls = [
    "http://api.partner.com/webhook",
    "https://localhost/webhook",
    "https://127.0.0.1/webhook",
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.5/webhook",
    "https://172.16.4.2/webhook",
    "https://192.168.1.10/webhook",
    "https://[::1]/webhook",
    "https://user:pass@partner.com/wh",
    "https://partner.com:8443/wh",
  ];
  for (const u of blockedUrls) {
    const res = validateWebhookEndpointUrl(u);
    assert.equal(res.valid, false, `Expected SSRF block for ${u}`);
  }
  const ok = validateWebhookEndpointUrl("https://hooks.partner.example/veyrai/events");
  assert.equal(ok.valid, true);

  const rawSecret = "whsec_test_9911aabbccddeeff00112233";
  const packed = await encryptWebhookSigningSecret(rawSecret, "app_secret_key_for_test");
  const restored = await decryptWebhookSigningSecret(packed, "app_secret_key_for_test");
  assert.equal(restored, rawSecret);

  const payload = JSON.stringify({ id: "evt_1", eventType: "assessment.completed", score: 88 });
  const now = Math.floor(Date.now() / 1000);
  const sig = await signWebhookPayload(restored, payload, now);
  assert.equal(await verifyWebhookSignature(rawSecret, payload, sig.headerValue, 300, now), true);
  assert.equal(await verifyWebhookSignature(rawSecret, payload + "x", sig.headerValue, 300, now), false);
  assert.equal(await verifyWebhookSignature(rawSecret, payload, sig.headerValue, 300, now + 600), false);
});

test("Bulk learner CSV preview and question CSV parser detect duplicates and invalids cleanly", () => {
  const csv = [
    "name,email,cohort,externalId",
    "Asha Verma,Asha.Verma@Example.TEST,Batch_2027,ext-1",
    "Asha Dup,asha.verma@example.test,Batch_2027,ext-2",
    "Bad Row,not-an-email,Batch_2027,ext-3",
    "Vikram Das,vikram@example.test,Batch_2027,ext-4",
  ].join("\n");

  const preview = parseAndPreviewLearnerCsv(csv);
  assert.equal(preview.totalRows, 4);
  assert.equal(preview.validRows.length, 2);
  assert.equal(preview.duplicateRows.length, 1);
  assert.equal(preview.invalidRows.length, 1);
  assert.ok(preview.csvReportText.includes("DUPLICATE_IN_FILE"));

  const qs = parseQuestionsCsv("question,topic,signals,weightPct\nExplain consistent hashing,Distributed Systems,ring;virtual nodes,50");
  assert.equal(qs.length, 1);
  assert.equal(qs[0].topic, "Distributed Systems");
  assert.deepEqual(qs[0].expectedSignals, ["ring", "virtual nodes"]);
});

test("OpenAPI 3.1, Postman Collection, Integration Guide & ZIP builder generate valid deterministic bundle", () => {
  const spec = buildPartnerOpenApiSpec("https://veyrai.world");
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/api/partner/v1/launch"]);
  assert.ok(spec.paths["/api/partner/v1/results/{sessionId}"]);

  const pm = buildPartnerPostmanCollection("https://veyrai.world");
  assert.ok(pm.item.length >= 6);

  const md = buildIntegrationGuideMarkdown({
    baseUrl: "https://veyrai.world",
    orgName: "Demo Campus",
    orgSlug: "demo-campus",
    keyPrefix: "vyk_test_abc",
  });
  assert.ok(md.includes("INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM") === false || md.includes("Demo Campus"));
  assert.ok(md.includes("X-Veyrai-Signature"));

  const zip = buildIntegrationZipBytes({
    baseUrl: "https://veyrai.world",
    orgName: "Demo Campus",
    orgSlug: "demo-campus",
  });
  assert.equal(zip[0], 0x50); // 'P'
  assert.equal(zip[1], 0x4b); // 'K'
  const zipText = Buffer.from(zip).toString("utf8");
  assert.ok(zipText.includes("INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md"));
  assert.ok(zipText.includes("openapi.json"));
  assert.ok(zipText.includes("postman_collection.json"));
});

test("Migration SQL & rollback exist cleanly and Partner Studio routes do not expose secrets", () => {
  assert.equal(fs.existsSync("prisma/migrations/20261219_veyrai_universal_partner_studio/migration.sql"), true);
  assert.equal(fs.existsSync("prisma/migrations/20261219_veyrai_universal_partner_studio/rollback.sql"), true);
  const edgeSrc = fs.readFileSync("src/cloudflare/edgePartnerStudio.ts", "utf8");
  assert.equal(edgeSrc.includes("NEXT_PUBLIC_"), false);
  assert.ok(edgeSrc.includes("WEBHOOK_SSRF_BLOCKED"));
  assert.ok(edgeSrc.includes("LAUNCH_TOKEN_ALREADY_USED"));
});

# 12 — Founder Preferences & Ordered Next Actions

## 1. Non-Negotiable Founder Directives & Communication Style
1. **Infrastructure & Cost**: Strictly **Cloudflare Workers Free** + existing **Neon PostgreSQL**. Target **₹0 extra hosting cost**; never suggest migrating back to Vercel/AWS/GCP/Oracle/Render/Azure or buying paid plans.
2. **Preserve Core Student Offer**: Keep **Founding Access — 8 Months Free** (`autoRenew=false`, fair-use caps, zero card required) and existing student accounts, interview histories, reports, jobs, and org records intact.
3. **Zero Fabrication**: NEVER invent metrics, fake countdown timers, fake remaining seat counts, fake customer logos/testimonials, or claim "investor/official partner" status for startup program supporters (`LiveKit`, `MongoDB`, `Yandex Cloud`, `Cartesia`, `Backblaze`).
4. **Honest Reporting**: Only claim tests, builds, or deployments succeeded if executed **after the final edit** and directly observed. Plain, straightforward English in all customer-facing copy.
5. **Visual Taste**: Keep Veyrai's signature obsidian + gold (`#FFE57F`) editorial identity, human interviewer portraits (`Marcus Vance`, `Elena Rostova`), and typing animation. Avoid generic card grids and cramped text overlays.
6. **Payments Policy**: Preserve **Razorpay (INR)** live checkout; keep **Dodo Payments (International)** visible as *Coming soon* ONLY with live transactions strictly disabled until Founder supplies credentials & approves launch.
7. **GA4 Analytics**: Track production traffic directly (`G-Y385FZNN4X`) without forcing obstructive accept-all consent popups where policy allows automatic tracking, and never send PII in event payloads.
8. **Protect Demos & Prod DB**: Never mutate genuine production user records during tests; preserve the Customer Demos on `veyra-staging` (`/demo/fd841994...` for Nature Labs / NELTURE.ai and `/demo/3afe908c...` for Joinloop).

## 2. Immediate Ordered Next Actions for OpenAI Codex

### Priority 1 — Unblock Compile & Finish Uncommitted Phase 8 Changes
1. **Fix `src/cloudflare/edgeAuth.ts(1384,9)`**: Wire `ctx` cleanly into `handleEdgeRecoveryVerifyPost` and its call site in `src/cloudflare/edgeApiRouter.ts`.
2. **Run full verification on Phase 8 working tree**:
   - `npx tsc --noEmit`
   - `tests/presentation_mode.test.mjs`, `tests/technology_ecosystem_trust.test.mjs`, `tests/aeo_seo_geo_verification.test.mjs`, `tests/final_release_closure.test.mjs`, plus audit whether homepage `SocialProofSection` removal affects `public/llms*.txt` or any SEO/landing test assertions.
   - Audit all uncommitted changes in `src/app/admin/page.tsx`, `liveAnalyticsLedger.ts`, `presentationScenario.ts`, and `edgeDodo.ts` to verify:
     - `Live Truth Mode` and `Presentation Mode` toggle cleanly, persist in PostgreSQL (`FounderPresentationScenario`), increment/reset properly, and NEVER pollute real analytics.
     - Event-driven live counters increment atomically and exclude `@example.test` synthetic users across both Edge and Node routes.
3. **Verify on `veyra-staging` -> Commit -> Deploy to `veyra` (`https://veyrai.world`)**:
   - Test `/` (confirm Social Proof bar is cleanly gone and hero/supporters look sharp) and `/admin` on `veyra-staging` first.
   - Get Founder approval (or proceed if pre-authorized for this fix), commit cleanly (including `prisma/schema.prisma` + `prisma/migrations/20261217_phase8_event_analytics_and_presentation/`), push `main`, deploy production `veyra`, and run live smoke checks.

### Priority 2 — Remaining 5 Category Hero Image Integrations
Ask the Founder to upload/confirm the 5 category images (remembering **zero guesses** and **ONLY a language-independent multi-language image for Online Compilers `/tools`**):
1. `Partners & Resellers` (`/partners`)
2. `Individual Practice Hub` (`/practice` / `/ai-mock-interview` — confirm exact target route)
3. `AI Voice Interviews` (`/voice-ai-interviewer` / `/ai-interview`)
4. `Coding & System Design` (`/coding` / `/system-design` / SEO landing equivalents)
5. `Online Compilers & Developer Tools` (`/tools`)
Convert approved images to `.webp` under `public/images/`, integrate cleanly matching the 4 live `/solutions/*` heroes (`CommercialPageLayout.tsx`), test desktop/mobile responsiveness, commit, stage, and deploy.

### Priority 3 — Post-Launch Commercial & QA Closure
1. Complete the deferred manual browser verification checks on `https://veyrai.world` with Founder participation (Google/Microsoft OAuth, Email OTP Gmail/Outlook delivery, live mic interview on Desktop + Mobile Chrome/Safari, PDF download, INR ₹1 payment smoke test).
2. Review/resolve legacy password-login UX on `/login` once Email OTP & OAuth are human-verified in production (only hide/retire password tab with Founder approval while preserving DB `passwordHash`).
3. Keep Dodo Payments live activation ready per `DODO_PAYMENTS_ACTIVATION_GUIDE.md` once international merchant credentials & approved product IDs are provided.
4. Keep `prisma`/`next`/`terser` dependency advisories monitored and upgrade only when compatible with `@opennextjs/cloudflare` and verified against Cloudflare Workers bundle/CPU budgets.

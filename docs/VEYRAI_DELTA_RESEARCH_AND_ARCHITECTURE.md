# Veyrai DELTA — Adaptive Skill Verification Infrastructure: Technical Architecture & Exploratory Research Design

## 1. The Repetitive Assessment Problem
Technical candidates applying across companies and training programs repeatedly complete near-identical baseline coding screens and technical interviews covering overlapping competencies (e.g., Python syntax, SQL joins, basic REST validation). Employers bear redundant screening time and reviewer fatigue without sharing standardized, verifiable evidence records, while universities and bootcamps lack longitudinal proof tying classroom evaluations to employer readiness policies.

## 2. Existing Approaches & Related Standards
VEYRAI DELTA builds on established competency, credential, and measurement literature without making unsupported novelty or patentability claims:
- **Evidence-Centered Design (ECD)** (Mislevy et al.): Separates *Student Model* (`CandidateSkillProfile`), *Evidence Model* (`SkillEvidence`, `EvidenceEvaluation`), and *Task Model* (`ReviewedAssessmentModule`).
- **Competency Taxonomies**: Inspired by SFIA-9 and O*NET structured proficiency rubrics across 15 engineering and AI collaboration domains.
- **Portable Credential Standards**: Outputs preview structures compatible with **W3C Verifiable Credentials v2.0** and **IMS Global Open Badges 3.0** (currently authenticated with platform HMAC-SHA256 integrity records; external multi-issuer Ed25519 DID KMS remains planned).
- **Existing Assessment Platforms**: Traditional ATS/coding tools use isolated per-employer invitations with limited cross-role evidence reuse or explicit policy-driven gap selection.

## 3. The DELTA Selection Mechanism (`selectionEngine.ts`)
Given an employer-approved `RoleSkillRequirement` and a candidate's authorized `SkillEvidence[]`:
1. Every required skill is evaluated deterministically against 7 checks: **Relevance**, **Proficiency**, **Methodology Compatibility**, **Difficulty**, **Recency (`maxEvidenceAgeDays`)**, **Verified Provenance (non-self-reported)**, and **Policy Reuse Allowance**.
2. Each requirement receives one of 7 auditable classifications:
   - `EVIDENCE_ACCEPTED`
   - `ADDITIONAL_EVIDENCE_REQUIRED`
   - `EVIDENCE_OUTDATED`
   - `EVIDENCE_INSUFFICIENT`
   - `EVIDENCE_INCOMPATIBLE`
   - `NOT_YET_ASSESSED`
   - `HUMAN_REVIEW_REQUIRED`
3. **LLM Isolation Guard**: LLMs never override mandatory employer policies, independent-assessment constraints, or evidence expiration rules.

## 4. Evidence Acceptance Policies
- **Self-Reported Separation**: Resume text (`ResumeIntelligenceDocument`) and unassessed GitHub claims persist strictly with `isSelfReported = true`, `isVerified = false`, and cannot produce `EVIDENCE_ACCEPTED`.
- **Collaboration Separation**: Independent performance (`independentScore`) and AI-assisted performance (`aiAssistedScore`) are stored separately. Unless `allowAiAssistedEvidence = true` and the competency is not in `mandatoryIndependentSkills`, AI-assisted evidence triggers `EVIDENCE_INCOMPATIBLE`.
- **Conflict & Dispute Handling**: Score spreads >= 35 points across recent verified sessions at equivalent difficulty or candidate challenges (`CHALLENGED`) route automatically to `HUMAN_REVIEW_REQUIRED`.

## 5. Assessment Selection Optimization (Greedy Set Cover)
Outstanding competencies form a universe $U$ covered by reviewed assessment modules $M = \{m_1, \dots, m_k\}$, where each module covers subset $S_i \subseteq U$ with estimated time $t_i$ and estimated delivery cost $c_i$:
- DELTA applies a deterministic greedy set-cover heuristic maximizing $\frac{|S_i \cap R|}{\max(1, t_i)(1 + c_i)}$ over eligible modules (respecting `INDEPENDENT` constraints) until $R = \emptyset$ or no reviewed module covers remaining custom skills.
- *Explicit Theoretical Boundary*: Greedy set cover offers an $O(\ln |U|)$ approximation ratio in weighted set cover rather than guaranteed mathematical optimality on arbitrary instances; all module durations (`estimatedMinutes`) are clearly labeled as estimates until compared against measured `actualDurationSeconds`.

## 6. Skill Transfer Verification (`transferEngine.ts`)
Completing one familiar prompt does not prove transferable understanding. Reviewed backend pilot modules pair foundational tasks (e.g., *Order-Processing REST API*) with transfer variants testing:
- Concurrency & duplicate requests (idempotency ledgers & atomic rollback)
- Security & failure boundaries (SSRF validation, tenant isolation, rate-limiting backpressure)
- AI output critique (detecting injected SQL/caching bugs in AI drafts)

## 7. Evaluation Limitations
- Isolated sandbox runs capture functional test output within configured CPU/time bounds (`timeoutMs: 3000`, `memoryMb: 64`) and cannot replicate multi-region production database contention.
- When live sandbox execution is unavailable or omitted, evaluator scores are conservatively capped and flagged in `limitations` rather than fabricating execution logs.
- No arbitrary scalar AI confidence probabilities are emitted.

## 8. Security & Privacy Architecture
- All `SkillEvidence`, `CandidateSkillProfile`, and transcripts remain private by default.
- External access requires active `OrganizationMember` scope (strictly bounded by `orgId`) or an expiring, revocable SHA-256 hashed `EvidenceSharingGrant` (`vdshr_...`).
- Public/shared token views never expose raw transcripts, audio recordings, confidential employer prompts, or personal contact metadata.
- Untrusted resume text, submitted code, and prompts undergo sanitization and never alter assessment policy evaluation.

## 9. Experimental Design — Exploratory Backend Engineering Pilot
The initial pilot targets Backend Engineering (`python`, `sql`, `rest-apis`, `distributed-caching`, `database-transactions`, `api-idempotency-concurrency`):
- **Group A (`CONTROL_FULL`)**: Candidates complete full baseline modules (`requireFullReassessment = true`).
- **Group B (`DELTA_REUSE`)**: Candidates with eligible verified evidence reuse accepted competencies and complete only gap/transfer modules.
- **Measured Metrics (`DeltaAssessmentPlan`, `DeltaAssessmentSession`, `/api/admin/delta-analytics`)**: Completion rate, `actualDurationSeconds` vs `estimatedMinutes`, AI delivery cost (`AIExecutionTrace`), human reviewer agreement/dispute rates, and employer approval rate.
- Results from initial cohorts remain exploratory until controlled multi-cohort sample sizes establish statistical power.

## 10. Potential Differentiation
Integrating live multi-modal verification (Cartesia voice interviews + real sandbox code execution + system design + deterministic resume triage) into one persistent PostgreSQL evidence graph enables transparent, policy-auditable skill reuse without separate silos or unverified AI black boxes.

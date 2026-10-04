# Veyra AI — Comprehensive Security Architecture

This document defines the end-to-end security posture of Veyra AI across application boundaries, identity governance, data persistence, and sandboxed execution environments.

---

## 1. Threat Model & Security Posture

| Threat Vector | Potential Impact | Mitigation in Veyra Architecture |
| :--- | :--- | :--- |
| **Credential & Secret Leakage** | Unauthorized infrastructure access, bill shock | Server-only environment validation (`src/lib/config/env.ts`), automated regex scrubbing in logger, strict boundary tests preventing `NEXT_PUBLIC_` leakage. |
| **Cross-Tenant Data Exposure** | Candidates accessing other candidates' evaluations | Multi-tenant isolation at the database layer; all Prisma queries strictly filter on `userId` or authenticated employer tenancy. |
| **Untrusted Code Execution** | Remote code execution on host/serverless worker | Remote sandbox architecture (Piston / Judge0). Code is executed in isolated ephemeral containers with no network egress. Local execution is strictly prohibited. |
| **Prompt Injection / Jailbreaking** | Candidate hijacking interviewer persona to pass | Input sanitization, strict system prompt delimitation, structured JSON schema outputs, multi-stage turn evaluation gating. |
| **DDoS & Voice Session Flooding** | Resource exhaustion, voice credit depletion | Cloudflare / Vercel Edge rate limiting, session-bound WebSocket auth, per-interview audio turn limits. |

---

## 2. Authentication & Multi-Tenant Authorization

1. **Role-Based Access Control (RBAC)**:
   - Three discrete roles: `CANDIDATE`, `EMPLOYER`, `ADMIN`.
   - Public signup strictly forces `role = CANDIDATE`. Body override attempts are discarded.
   - Employer and Admin routes are protected by server-side middleware and cryptographic JWT session validation.
2. **Session Integrity**:
   - `AUTH_SECRET` is strictly enforced (startup fails fast if unset in production).
   - HTTP-only, secure, `SameSite=Lax` cookies for browser sessions.
   - Password hashing utilizes modern cryptographic stretching (bcrypt / argon2) with timing-safe comparisons.
3. **Multi-Tenant Data Isolation**:
   - Every candidate profile, interview turn, resume, and evaluation scorecard belongs strictly to a `userId`.
   - No unscoped `findMany()` queries are permitted on sensitive entities.

---

## 3. Remote Code Sandbox Isolation

When evaluating coding challenges, Veyra strictly avoids running code in the Node.js runtime process:

```mermaid
flowchart LR
    Candidate[Candidate Browser] -->|POST /api/code/execute| VeyraAPI[Veyra Serverless Backend]
    VeyraAPI -->|Authenticated HTTPS| Sandbox[Isolated Remote Sandbox: Piston / Judge0]
    Sandbox -->|Isolated Container (No Network, 2s Timeout, 128MB RAM)| Output[Standard Out / Exit Code]
    Output -->|JSON Response| VeyraAPI
    VeyraAPI --> Candidate
```

- **Execution Timeout**: Hard-capped at 2,000 milliseconds.
- **Memory Ceiling**: 128 MB RAM per execution.
- **Network Access**: Completely disabled inside execution containers.
- **Zero Local Fallback Policy**: If the remote sandbox is unreachable or unconfigured, execution returns a graceful unavailable message rather than executing locally.

---

## 4. Secret Isolation & Zero-Leakage Policy

1. **Client vs. Server Separation**:
   - No database URLs, AI API keys, or JWT secrets are prefixed with `NEXT_PUBLIC_`.
   - Verified continuously by automated test `tests/security_secrets.test.mjs`.
2. **Runtime Redaction**:
   - The structured logger (`src/lib/observability/logger.ts`) scrubs API keys, Bearer tokens, passwords, and private headers before writing to stdout or Cloud Logging.
3. **Secret Manager Support**:
   - On Google Cloud, secrets are fetched dynamically from Google Secret Manager or injected as environment variables via Cloud Run secret volume mounts.

---

## 5. Candidate Privacy & Data Retention

1. **Audio Streams**:
   - Audio chunks transmitted over WebSockets are streamed directly to Cartesia / Deepgram for realtime transcription and speech synthesis.
   - Raw audio buffers are discarded immediately after transcription; only the text transcript is retained for scorecard generation.
2. **Resume & PII Handling**:
   - Resumes uploaded by candidates are stored in encrypted object storage (GCS / Neon S3) using customer-isolated keys.
   - Candidate has self-service capability to delete profile data via `/api/auth/delete-data`.

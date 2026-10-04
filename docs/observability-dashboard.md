# Veyra AI — Observability & Google Cloud Monitoring Dashboard

This document defines the metrics, trace schemas, log formats, and Google Cloud Monitoring (Operations Suite) dashboard configuration for Veyra AI.

---

## 1. Structured Logging Schema

All server logs are emitted in JSON format compliant with Google Cloud Logging specifications:

```json
{
  "timestamp": "2026-10-04T12:00:00.000Z",
  "severity": "INFO",
  "message": "AI conversational turn completed successfully",
  "logging.googleapis.com/trace": "projects/veyra-ai-prod/traces/4d99cd2a-0581-49f0-a6b5-f873b56d3bd0",
  "logging.googleapis.com/spanId": "0000000000000001",
  "context": {
    "requestId": "req_8f192b0c",
    "userId": "usr_c83d91ae",
    "interviewId": "int_481029ba",
    "turnId": 12,
    "provider": "gemini",
    "model": "gemini-1.5-flash",
    "latencyMs": 482,
    "tokens": {
      "promptTokens": 1420,
      "candidateTokens": 118,
      "totalTokens": 1538
    }
  }
}
```

---

## 2. Key Metrics & Monitoring Queries (MQL)

### 2.1 Voice Turn Latency (P50 & P95)
Measures the end-to-end turnaround latency from candidate utterance completion to initial TTS audio streaming:

```mql
fetch cloud_run_revision
| metric 'run.googleapis.com/request_latencies'
| filter resource.service_name == 'veyra-production'
| group_by 1m, [latency_p95: percentile(value.request_latencies, 95)]
| every 1m
```

### 2.2 Gemini AI Provider Error Rate & Fallback Triggers
Tracks non-200 responses and circuit-breaker trip events:

```mql
fetch generic_task
| metric 'logging.googleapis.com/user/ai_provider_circuit_trips'
| filter metric.provider == 'gemini'
| align rate(1m)
| every 1m
```

### 2.3 Concurrent Live Voice Sessions
Tracks active WebSocket streams connected to interview rooms:

```mql
fetch cloud_run_revision
| metric 'run.googleapis.com/container/active_instances'
| filter resource.service_name == 'veyra-production'
| group_by 1m, [active_instances: mean(val())]
| every 1m
```

---

## 3. Alert Policies & Notification Channels

| Alert Name | Condition | Window | Severity | Action |
| :--- | :--- | :--- | :--- | :--- |
| **High Turn Latency** | P95 latency $> 2,500\text{ms}$ | 5 minutes | SEV-2 | Pager alert to engineering lead |
| **Circuit Breaker Active** | Gemini circuit trips $> 3$ times | 3 minutes | SEV-2 | Verify quota & credit burn status |
| **Database Pool Saturation** | Connection wait $> 1,000\text{ms}$ | 2 minutes | SEV-1 | Check active queries & connection pool |
| **Budget Consumption Spike** | Daily spend $> \$5.00$ | 1 hour | SEV-3 | Audit high-volume token callers |

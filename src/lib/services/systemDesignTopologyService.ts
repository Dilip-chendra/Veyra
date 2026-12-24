/**
 * Veyrai System Design Canvas Topology Analyzer & Deterministic Stress Simulator
 *
 * Pure zero-Node-dependency service shared across:
 * - SystemDesignCanvas.tsx (instant client analysis, real 10x Load & Outage Failover simulation)
 * - LiveRoom.tsx & Cartesia Managed Agent context (compact architectural digest for AI awareness)
 * - Backend Turn / Evaluation Services (evidence-grounded rubric scoring on architecture diagrams)
 *
 * Note: Simulation metrics and alerts produced here are labeled as deterministic graph simulations
 * rather than synthetic fake telemetry.
 */

export interface CanvasNodeInput {
  id: string;
  type: string;
  label: string;
  x?: number;
  y?: number;
  config?: {
    replicas?: number;
    capacityRps?: number;
    evictionPolicy?: string;
    consistency?: string;
    multiRegion?: boolean;
    notes?: string;
  };
}

export interface CanvasEdgeInput {
  id: string;
  from?: string;
  to?: string;
  source?: string;
  target?: string;
  label?: string;
  protocol?: string;
}

export interface TopologyBottleneck {
  severity: "critical" | "warning" | "info";
  code: string;
  title: string;
  detail: string;
  affectedNodeIds: string[];
  affectedEdgeIds: string[];
}

export interface TopologyAnalysisResult {
  nodeCount: number;
  edgeCount: number;
  disconnectedNodeIds: string[];
  spofNodeIds: string[];
  hasLoadBalancer: boolean;
  hasCache: boolean;
  hasQueue: boolean;
  hasDatabase: boolean;
  hasReplicaOrMultiNodeDb: boolean;
  estimatedCapacityRps: number;
  bottlenecks: TopologyBottleneck[];
  aiDigest: {
    componentsSummary: string;
    connectionsSummary: string;
    nodeLabels: string[];
    edgeCount: number;
    simulationAlerts: string[];
  };
}

const MAX_SAFE_LABEL = 48;

function safeLabel(raw: string): string {
  return String(raw || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/<\/?[a-z_]+>/gi, "")
    .trim()
    .slice(0, MAX_SAFE_LABEL);
}

function classifyNodeRole(node: CanvasNodeInput): {
  isClient: boolean;
  isLoadBalancer: boolean;
  isGateway: boolean;
  isService: boolean;
  isCache: boolean;
  isDatabase: boolean;
  isQueue: boolean;
  isObservability: boolean;
} {
  const hay = `${node.type || ""} ${node.label || ""}`.toLowerCase();
  return {
    isClient: /client|browser|mobile|user|web app/.test(hay),
    isLoadBalancer: /lb|load[_\s-]?balanc|cdn|edge|nginx|haproxy/.test(hay),
    isGateway: /gateway|api[_\s-]?gw|ingress|proxy|auth/.test(hay),
    isService: /service|worker|micro|compute|api|server|engine|ml/.test(hay),
    isCache: /cache|redis|memcache|valkey/.test(hay),
    isDatabase: /db|database|postgres|mysql|mongo|dynamo|shard|store|blob|s3|warehouse|vector/.test(hay),
    isQueue: /queue|kafka|rabbit|sqs|pubsub|broker|stream|event/.test(hay),
    isObservability: /monitor|metric|log|trace|alert|prometheus|grafana/.test(hay),
  };
}

/**
 * Computes real graph-topology findings for a system design canvas diagram, supporting both
 * `baseline`, `10x_load`, and `outage_failover` simulation scenarios.
 */
export function analyzeSystemDesignTopology(
  nodes: readonly CanvasNodeInput[],
  edges: readonly CanvasEdgeInput[],
  scenario: "baseline" | "10x_load" | "outage_failover" = "baseline"
): TopologyAnalysisResult {
  const adjOut = new Map<string, string[]>();
  const adjIn = new Map<string, string[]>();
  const nodeMap = new Map<string, CanvasNodeInput>();

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    adjOut.set(n.id, []);
    adjIn.set(n.id, []);
  }
  const validEdges: CanvasEdgeInput[] = [];
  for (const e of edges) {
    const fromId = String(e.from || e.source || "");
    const toId = String(e.to || e.target || "");
    if (!fromId || !toId || !nodeMap.has(fromId) || !nodeMap.has(toId)) continue;
    validEdges.push({ ...e, from: fromId, to: toId });
    adjOut.get(fromId)!.push(toId);
    adjIn.get(toId)!.push(fromId);
  }

  const disconnectedNodeIds = nodes
    .filter((n) => (adjOut.get(n.id)?.length || 0) === 0 && (adjIn.get(n.id)?.length || 0) === 0)
    .map((n) => n.id);

  let hasLoadBalancer = false;
  let hasCache = false;
  let hasQueue = false;
  let hasDatabase = false;
  let hasReplicaOrMultiNodeDb = false;
  let serviceCount = 0;

  const dbNodes: CanvasNodeInput[] = [];
  const serviceNodes: CanvasNodeInput[] = [];
  const lbNodes: CanvasNodeInput[] = [];
  const cacheNodes: CanvasNodeInput[] = [];
  const spofNodeIds: string[] = [];

  for (const n of nodes) {
    const role = classifyNodeRole(n);
    const replicas = Math.max(1, Number(n.config?.replicas || 1));
    const isMulti = replicas > 1 || Boolean(n.config?.multiRegion) || /replica|cluster|sharded|primary\/replica/i.test(n.label);
    if (role.isLoadBalancer) {
      hasLoadBalancer = true;
      lbNodes.push(n);
    }
    if (role.isCache) {
      hasCache = true;
      cacheNodes.push(n);
    }
    if (role.isQueue) hasQueue = true;
    if (role.isDatabase) {
      hasDatabase = true;
      dbNodes.push(n);
      if (isMulti) hasReplicaOrMultiNodeDb = true;
    }
    if (role.isService || role.isGateway) {
      serviceCount += 1;
      serviceNodes.push(n);
    }

    const totalDegree = (adjOut.get(n.id)?.length || 0) + (adjIn.get(n.id)?.length || 0);
    // Single-replica stateful or routing choke point with >=2 dependent connections
    if (!role.isClient && !role.isObservability && !isMulti && totalDegree >= 2 && !role.isLoadBalancer) {
      spofNodeIds.push(n.id);
    }
  }

  if (dbNodes.length >= 2) hasReplicaOrMultiNodeDb = true;

  // Compute heuristic throughput ceiling from configured component capacities + architecture patterns
  let baseRps = Math.max(500, serviceCount * 1500);
  if (hasLoadBalancer) baseRps = Math.round(baseRps * 1.6);
  if (hasCache) baseRps = Math.round(baseRps * 1.8);
  if (hasQueue) baseRps = Math.round(baseRps * 1.25);
  if (hasDatabase && !hasCache && !hasReplicaOrMultiNodeDb) baseRps = Math.min(baseRps, 2500);
  for (const n of nodes) {
    if (n.config?.capacityRps && n.config.capacityRps > 0 && n.config.capacityRps < baseRps && classifyNodeRole(n).isDatabase) {
      baseRps = Math.max(n.config.capacityRps, Math.round(baseRps * 0.7));
    }
  }

  const bottlenecks: TopologyBottleneck[] = [];

  if (nodes.length === 0) {
    bottlenecks.push({
      severity: "critical",
      code: "EMPTY_CANVAS",
      title: "Empty Architecture Diagram",
      detail: "Add components (Load Balancer, API/Services, Cache, Database) and connect data flows before simulating.",
      affectedNodeIds: [],
      affectedEdgeIds: [],
    });
  } else {
    if (disconnectedNodeIds.length > 0 && nodes.length > 1) {
      bottlenecks.push({
        severity: "warning",
        code: "ORPHAN_COMPONENTS",
        title: `${disconnectedNodeIds.length} Unconnected Component(s)`,
        detail: `Connect isolated nodes (${disconnectedNodeIds
          .slice(0, 3)
          .map((id) => safeLabel(nodeMap.get(id)?.label || id))
          .join(", ")}) to clarify request and storage data flows.`,
        affectedNodeIds: disconnectedNodeIds,
        affectedEdgeIds: [],
      });
    }

    if (scenario === "10x_load" || scenario === "baseline") {
      if (!hasLoadBalancer && nodes.length >= 2) {
        const directTargetIds = validEdges
          .filter((e) => e.from && nodeMap.has(e.from) && classifyNodeRole(nodeMap.get(e.from)!).isClient)
          .map((e) => e.to!)
          .filter(Boolean);
        bottlenecks.push({
          severity: scenario === "10x_load" ? "critical" : "warning",
          code: "MISSING_LOAD_BALANCER",
          title: "No Load Balancer / Edge Ingress",
          detail:
            scenario === "10x_load"
              ? "At 10x traffic surge (~100k RPS), direct client-to-service traffic will overwhelm single instances without L7 load balancing + rate limiting."
              : "Consider placing a Load Balancer or API Gateway ahead of backend compute to distribute traffic and terminate TLS.",
          affectedNodeIds: directTargetIds.length > 0 ? directTargetIds : serviceNodes.slice(0, 2).map((n) => n.id),
          affectedEdgeIds: [],
        });
      }

      if (hasDatabase && !hasCache && serviceNodes.length >= 1) {
        bottlenecks.push({
          severity: scenario === "10x_load" ? "critical" : "warning",
          code: "DB_HOT_READ_NO_CACHE",
          title: "Uncached Database Read Path",
          detail:
            scenario === "10x_load"
              ? `10x read surge hits ${dbNodes.map((d) => safeLabel(d.label)).join(", ")} directly without a distributed cache (Redis/CDN) -> connection pool saturation.`
              : "Adding a read cache (Redis / Memcached) ahead of primary storage protects database IOPS under hot-key read bursts.",
          affectedNodeIds: dbNodes.map((d) => d.id),
          affectedEdgeIds: validEdges
            .filter((e) => dbNodes.some((d) => d.id === e.to))
            .map((e) => e.id),
        });
      }

      if (scenario === "10x_load" && !hasQueue && serviceNodes.length >= 2) {
        bottlenecks.push({
          severity: "warning",
          code: "SYNC_BACKPRESSURE_NO_QUEUE",
          title: "Synchronous Processing Under 10x Spike",
          detail:
            "No async Message Queue (Kafka/SQS) detected to buffer write spikes; synchronous service calls risk cascading timeout retries.",
          affectedNodeIds: serviceNodes.slice(0, 2).map((n) => n.id),
          affectedEdgeIds: [],
        });
      }
    }

    if (scenario === "outage_failover") {
      if (hasDatabase && !hasReplicaOrMultiNodeDb) {
        bottlenecks.push({
          severity: "critical",
          code: "SINGLE_PRIMARY_DB_SPOF",
          title: "Single-Node Database Point of Failure",
          detail: `If ${safeLabel(dbNodes[0]?.label || "Primary DB")} suffers a zone outage, writes & reads halt completely. Configure multi-AZ read replicas or increase replica count >= 2.`,
          affectedNodeIds: dbNodes.map((d) => d.id),
          affectedEdgeIds: validEdges
            .filter((e) => dbNodes.some((d) => d.id === e.to || d.id === e.from))
            .map((e) => e.id),
        });
      }
      if (serviceNodes.length > 0 && serviceNodes.every((n) => Math.max(1, n.config?.replicas || 1) === 1)) {
        bottlenecks.push({
          severity: "warning",
          code: "SINGLE_INSTANCE_COMPUTE",
          title: "Stateless Services Lack Redundant Replicas",
          detail: "Configure >=2 replicas across availability zones on critical services so regional failover remains zero-downtime.",
          affectedNodeIds: serviceNodes.map((s) => s.id),
          affectedEdgeIds: [],
        });
      }
      if (hasCache && cacheNodes.every((c) => Math.max(1, c.config?.replicas || 1) === 1)) {
        bottlenecks.push({
          severity: "info",
          code: "CACHE_THUNDERING_HERD",
          title: "Single-Cluster Cache Warmup Risk",
          detail: "If cache failover resets warm keys, protect the DB with singleflight request coalescing and jittered TTLs.",
          affectedNodeIds: cacheNodes.map((c) => c.id),
          affectedEdgeIds: [],
        });
      }
    }
  }

  const nodeLabels = nodes.map((n) => {
    const rep = n.config?.replicas && n.config.replicas > 1 ? ` x${n.config.replicas}` : "";
    return `${safeLabel(n.label)}${rep}`;
  });
  const componentsSummary = nodes
    .slice(0, 14)
    .map((n) => {
      const cfgParts: string[] = [];
      if (n.config?.replicas) cfgParts.push(`${n.config.replicas}r`);
      if (n.config?.capacityRps) cfgParts.push(`${n.config.capacityRps}rps`);
      if (n.config?.consistency) cfgParts.push(safeLabel(n.config.consistency));
      return `${safeLabel(n.label)}(${safeLabel(n.type)}${cfgParts.length ? ":" + cfgParts.join("/") : ""})`;
    })
    .join(", ");
  const connectionsSummary = validEdges
    .slice(0, 16)
    .map((e) => {
      const fromKey = e.from || e.source || "";
      const toKey = e.to || e.target || "";
      const f = safeLabel(nodeMap.get(fromKey)?.label || fromKey);
      const t = safeLabel(nodeMap.get(toKey)?.label || toKey);
      const lbl = e.label ? ` [${safeLabel(e.label)}]` : "";
      return `${f}->${t}${lbl}`;
    })
    .join("; ");

  return {
    nodeCount: nodes.length,
    edgeCount: validEdges.length,
    disconnectedNodeIds,
    spofNodeIds,
    hasLoadBalancer,
    hasCache,
    hasQueue,
    hasDatabase,
    hasReplicaOrMultiNodeDb,
    estimatedCapacityRps: baseRps,
    bottlenecks,
    aiDigest: {
      componentsSummary,
      connectionsSummary,
      nodeLabels,
      edgeCount: validEdges.length,
      simulationAlerts: bottlenecks.map((b) => `${b.title}: ${b.detail}`),
    },
  };
}

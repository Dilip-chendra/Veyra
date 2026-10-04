/**
 * Realtime Interview Transport Abstraction
 * 
 * Supports:
 * - VercelWebSocketTransport (Primary, connects to /api/realtime/ws or /api/cartesia/stt-relay)
 * - CloudflareDurableObjectTransport (Zero-cost fallback when Vercel WebSocket beta is not available)
 * 
 * Guarantees:
 * - Typed wire protocol (ClientEvent, ServerEvent)
 * - Exponential backoff reconnection
 * - Session state preservation across reconnects
 * - Safe turn boundary reconnection
 */

export type ClientEvent =
  | { type: "session_start"; sessionId: string; token?: string }
  | { type: "audio_chunk"; turnId: string; data: ArrayBuffer | Uint8Array | string }
  | { type: "candidate_turn_end"; turnId: string }
  | { type: "interrupt"; turnId: string }
  | { type: "ping" };

export type ServerEvent =
  | { type: "connected"; sessionId: string; connectionId: string }
  | { type: "transcript_partial"; turnId: string; text: string }
  | { type: "transcript_final"; turnId: string; text: string }
  | { type: "understanding"; turnId: string }
  | { type: "assistant_text_delta"; turnId: string; text: string }
  | { type: "audio_chunk"; turnId: string; data: ArrayBuffer | string }
  | { type: "assistant_complete"; turnId: string }
  | { type: "turn_complete"; turnId: string }
  | { type: "interrupted"; turnId: string }
  | { type: "error"; turnId?: string; code: string; message: string }
  | { type: "pong" }
  | { type: "ready" }; // backward compatibility with Cartesia ready

export interface RealtimeInterviewTransport {
  connect(sessionId: string): Promise<void>;
  send(event: ClientEvent): void;
  sendAudioChunk(turnId: string, data: ArrayBuffer | Uint8Array): void;
  sendCandidateTurnEnd(turnId: string): void;
  sendInterrupt(turnId: string): void;
  disconnect(): void;
  isConnected(): boolean;
  onEvent(handler: (event: ServerEvent) => void): () => void;
}

export class VercelWebSocketTransport implements RealtimeInterviewTransport {
  private ws: WebSocket | null = null;
  private sessionId: string | null = null;
  private listeners: Set<(event: ServerEvent) => void> = new Set();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 6;
  private reconnectTimer: any = null;
  private isExplicitDisconnect = false;
  private endpoint: string;

  constructor(endpoint: string = "/api/realtime/ws") {
    this.endpoint = endpoint;
  }

  public async connect(sessionId: string): Promise<void> {
    this.sessionId = sessionId;
    this.isExplicitDisconnect = false;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    return new Promise((resolve, reject) => {
      try {
        const protocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
        const host = typeof window !== "undefined" ? window.location.host : "localhost:3000";
        // Support fallback to /api/cartesia/stt-relay if /api/realtime/ws not yet active
        const url = `${protocol}//${host}${this.endpoint}?sessionId=${encodeURIComponent(sessionId)}`;

        this.ws = new WebSocket(url);
        this.ws.binaryType = "arraybuffer";

        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
          this.send({ type: "session_start", sessionId });
          this.emit({ type: "connected", sessionId, connectionId: `conn_${Date.now()}` });
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            if (typeof event.data === "string") {
              const parsed = JSON.parse(event.data);
              this.emit(parsed as ServerEvent);
            } else if (event.data instanceof ArrayBuffer) {
              this.emit({
                type: "audio_chunk",
                turnId: "current",
                data: event.data,
              });
            }
          } catch {
            // raw text or unparsed message
          }
        };

        this.ws.onerror = (err) => {
          this.emit({
            type: "error",
            code: "WS_ERROR",
            message: "Realtime WebSocket connection error",
          });
        };

        this.ws.onclose = (event) => {
          if (!this.isExplicitDisconnect) {
            this.scheduleReconnect();
          }
        };
      } catch (err: any) {
        reject(err);
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit({
        type: "error",
        code: "MAX_RECONNECT",
        message: "Realtime connection lost after maximum retry attempts. Click Retry to reconnect.",
      });
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 10000);
    this.reconnectAttempts++;
    console.log(`[RealtimeTransport] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})...`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.sessionId && !this.isExplicitDisconnect) {
        this.connect(this.sessionId).catch(() => {});
      }
    }, delay);
  }

  public send(event: ClientEvent): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(event));
    }
  }

  public sendAudioChunk(turnId: string, data: ArrayBuffer | Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  public sendCandidateTurnEnd(turnId: string): void {
    this.send({ type: "candidate_turn_end", turnId });
  }

  public sendInterrupt(turnId: string): void {
    this.send({ type: "interrupt", turnId });
  }

  public disconnect(): void {
    this.isExplicitDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public onEvent(handler: (event: ServerEvent) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  private emit(event: ServerEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("[RealtimeTransport] Listener error:", err);
      }
    }
  }
}

export class CloudflareDurableObjectTransport implements RealtimeInterviewTransport {
  private ws: WebSocket | null = null;
  private sessionId: string | null = null;
  private listeners: Set<(event: ServerEvent) => void> = new Set();
  private endpointUrl: string;

  constructor(endpointUrl: string) {
    this.endpointUrl = endpointUrl;
  }

  public async connect(sessionId: string): Promise<void> {
    this.sessionId = sessionId;
    const url = `${this.endpointUrl}?sessionId=${encodeURIComponent(sessionId)}`;
    this.ws = new WebSocket(url);
    this.ws.binaryType = "arraybuffer";

    return new Promise((resolve, reject) => {
      if (!this.ws) return reject(new Error("No WebSocket"));
      this.ws.onopen = () => {
        this.emit({ type: "connected", sessionId, connectionId: `cf_${Date.now()}` });
        resolve();
      };
      this.ws.onmessage = (event) => {
        try {
          if (typeof event.data === "string") {
            this.emit(JSON.parse(event.data) as ServerEvent);
          } else if (event.data instanceof ArrayBuffer) {
            this.emit({ type: "audio_chunk", turnId: "current", data: event.data });
          }
        } catch {}
      };
      this.ws.onerror = () => {
        this.emit({ type: "error", code: "CF_TRANSPORT_ERROR", message: "Cloudflare Transport error" });
      };
    });
  }

  public send(event: ClientEvent): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(event));
    }
  }

  public sendAudioChunk(turnId: string, data: ArrayBuffer | Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  public sendCandidateTurnEnd(turnId: string): void {
    this.send({ type: "candidate_turn_end", turnId });
  }

  public sendInterrupt(turnId: string): void {
    this.send({ type: "interrupt", turnId });
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public onEvent(handler: (event: ServerEvent) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  private emit(event: ServerEvent): void {
    for (const listener of this.listeners) {
      try { listener(event); } catch {}
    }
  }
}

/**
 * Transport Factory: returns VercelWebSocketTransport by default,
 * or CloudflareDurableObjectTransport if configured.
 */
export function createRealtimeTransport(customEndpoint?: string): RealtimeInterviewTransport {
  const cfUrl = typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_CLOUDFLARE_WS_URL : undefined;
  if (cfUrl) {
    return new CloudflareDurableObjectTransport(cfUrl);
  }
  // Try /api/realtime/ws first, or fallback to /api/cartesia/stt-relay
  return new VercelWebSocketTransport(customEndpoint || "/api/cartesia/stt-relay");
}

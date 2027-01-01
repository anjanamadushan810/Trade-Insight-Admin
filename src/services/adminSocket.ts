"use client";

import { API_BASE_URL, refreshAdminToken } from "@/services/adminClient";
import { useAdminAuthStore } from "@/stores/adminAuthStore";

export interface AdminConsoleEvent {
  id: string;
  timestamp: string;
  level: "info" | "success" | "warn" | "error" | string;
  category: "system" | "trades" | "signals" | "bots" | string;
  message: string;
}

const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL ||
  API_BASE_URL.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");

export function buildAdminWsUrl(path: string, accessToken: string): string {
  const cleanBase = WS_BASE.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}${cleanPath}?access_token=${encodeURIComponent(accessToken)}`;
}

export type WsConnectionState = "disconnected" | "connecting" | "live" | "preview";

export class AdminConsoleChannel {
  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = true;

  constructor(
    private readonly onEvent: (ev: AdminConsoleEvent) => void,
    private readonly onStateChange: (state: WsConnectionState) => void
  ) {}

  start(): void {
    if (typeof window === "undefined") return;
    const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore.getState();
    if (!accessToken || !rbacVerified || isPreviewMode) {
      this.onStateChange("preview");
      return;
    }
    this.stopped = false;
    void this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.onStateChange("disconnected");
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    this.clearTimers();

    const { accessToken, rbacVerified, isPreviewMode } = useAdminAuthStore.getState();
    if (!accessToken || !rbacVerified || isPreviewMode) {
      this.onStateChange("preview");
      return;
    }

    this.onStateChange("connecting");
    const socket = new WebSocket(buildAdminWsUrl("/ws/console", accessToken));
    this.ws = socket;

    socket.onopen = () => {
      this.attempt = 0;
      this.onStateChange("live");
      this.pingTimer = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "ping" }));
        }
      }, 15_000);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as Record<string, unknown>;
        if (data.type === "pong") return;
        const msg = typeof data.message === "string" ? data.message : JSON.stringify(data);
        const tsRaw =
          typeof data.timestamp === "string"
            ? data.timestamp
            : typeof data.ts === "string"
              ? data.ts
              : "";
        const formattedTime = tsRaw
          ? new Date(tsRaw).toLocaleTimeString([], { hour12: false })
          : new Date().toLocaleTimeString([], { hour12: false });

        this.onEvent({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: formattedTime,
          level: String(data.level ?? "info"),
          category: String(data.category ?? "system"),
          message: msg,
        });
      } catch {
        // ignore malformed frames
      }
    };

    socket.onclose = async (ev) => {
      this.clearTimers();
      if (this.stopped) return;
      this.onStateChange("disconnected");

      if (ev.code === 4401) {
        const refreshed = await refreshAdminToken();
        if (!refreshed) {
          this.stop();
          return;
        }
      }

      const delay = Math.min(12_000, 1000 * Math.pow(1.6, this.attempt));
      this.attempt += 1;
      this.reconnectTimer = setTimeout(() => {
        void this.connect();
      }, delay);
    };

    socket.onerror = () => {
      socket.close();
    };
  }
}

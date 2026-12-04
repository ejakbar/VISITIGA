"use client";

import { io, type Socket } from "socket.io-client";
import type { UserRole } from "@/lib/auth";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:4000";

let sharedSocket: Socket | null = null;

export function getRealtimeSocket(auth?: {
  role?: UserRole;
  userId?: string;
}): Socket {
  if (!sharedSocket) {
    sharedSocket = io(WS_URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      withCredentials: true,
      auth,
    });
  } else if (auth && sharedSocket.connected) {
    sharedSocket.emit("joinRole", auth);
  }
  return sharedSocket;
}

"use client";

import { io, type Socket } from "socket.io-client";
import { getStoredSession, type UserRole } from "@/lib/auth";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:4000";

let sharedSocket: Socket | null = null;
let sharedSocketToken: string | undefined;

export function resetRealtimeSocket() {
  if (sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
    sharedSocketToken = undefined;
  }
}

export function getRealtimeSocket(auth?: {
  role?: UserRole;
  userId?: string;
}): Socket {
  const token = getStoredSession()?.accessToken;
  if (sharedSocket && sharedSocketToken !== token) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }

  if (!sharedSocket) {
    sharedSocketToken = token;
    sharedSocket = io(WS_URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      withCredentials: false,
      auth: {
        ...auth,
        token,
      },
    });
  } else if (auth && sharedSocket.connected) {
    sharedSocket.emit("joinRole", auth);
  }
  return sharedSocket;
}

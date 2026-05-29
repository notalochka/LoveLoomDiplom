import io from "socket.io-client";
import { usePresenceStore } from "../store/usePresenceStore";

const SOCKET_URL =
  import.meta.env.MODE === "development"
    ? import.meta.env.VITE_SOCKET_URL || "http://localhost:5500"
    : "/";

let socket = null;

function emitPresenceSnapshotRequest() {
  try {
    if (socket?.connected) socket.emit("presence:requestSnapshot");
  } catch (_) {}
}

export function requestPresenceSnapshot() {
  emitPresenceSnapshotRequest();
  queueMicrotask(emitPresenceSnapshotRequest);
  setTimeout(emitPresenceSnapshotRequest, 400);
}

export const initializeSocket = (userId) => {
  unsubscribePresence();
  if (socket) {
    socket.disconnect();
  }

  socket = io(SOCKET_URL, {
    auth: { userId },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 8000,
  });
};

let presenceSnapHandler = null;
let presenceUpdateHandler = null;
let presenceConnectHandler = null;

export function subscribePresence() {
  if (!socket) return;
  unsubscribePresence();

  presenceSnapHandler = (payload) => {
    usePresenceStore.getState().applySnapshot(payload?.onlineUserIds);
  };
  presenceUpdateHandler = (payload) => {
    if (payload == null || payload.userId == null) return;
    usePresenceStore.getState().setOnline(String(payload.userId), Boolean(payload.online));
  };

  socket.on("presence:snapshot", presenceSnapHandler);
  socket.on("presence:update", presenceUpdateHandler);

  presenceConnectHandler = () => {
    requestPresenceSnapshot();
  };
  socket.on("connect", presenceConnectHandler);

  if (socket.connected) {
    requestPresenceSnapshot();
  }
}

export function unsubscribePresence() {
  if (!socket) return;
  if (presenceSnapHandler) {
    socket.off("presence:snapshot", presenceSnapHandler);
    presenceSnapHandler = null;
  }
  if (presenceUpdateHandler) {
    socket.off("presence:update", presenceUpdateHandler);
    presenceUpdateHandler = null;
  }
  if (presenceConnectHandler) {
    socket.off("connect", presenceConnectHandler);
    presenceConnectHandler = null;
  }
}


export const getSocket = () => {
  if (!socket) {
    throw new Error("Socket not initialized");
  }
  return socket;
};

export const disconnectSocket = () => {
  unsubscribePresence();
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

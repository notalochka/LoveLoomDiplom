import { Server } from "socket.io";
import User from "../models/User.js";

let io;

const userSocketIds = new Map();

function uidKey(userId) {
  return String(userId);
}

function addUserSocket(userId, socketId) {
  const k = uidKey(userId);
  let set = userSocketIds.get(k);
  if (!set) {
    set = new Set();
    userSocketIds.set(k, set);
  }
  const prev = set.size;
  set.add(socketId);
  return { prevCount: prev, newCount: set.size };
}

function removeUserSocket(userId, socketId) {
  const k = uidKey(userId);
  const set = userSocketIds.get(k);
  if (!set) return { prevCount: 0, newCount: 0 };
  const prev = set.size;
  set.delete(socketId);
  if (set.size === 0) userSocketIds.delete(k);
  return { prevCount: prev, newCount: set.size };
}

function isUserOnline(userId) {
  const set = userSocketIds.get(uidKey(userId));
  return Boolean(set && set.size > 0);
}

async function onlineAmongMatches(userId) {
  const doc = await User.findById(userId).select("matches").lean();
  if (!doc?.matches?.length) return [];
  const online = [];
  for (const mid of doc.matches) {
    if (isUserOnline(mid)) online.push(uidKey(mid));
  }
  return online;
}

async function notifyMatchesPresence(userId, online) {
  const doc = await User.findById(userId).select("matches").lean();
  if (!doc?.matches?.length || !io) return;
  const payload = { userId: uidKey(userId), online };
  for (const mid of doc.matches) {
    io.to(`user:${uidKey(mid)}`).emit("presence:update", payload);
  }
}

export function forcePresenceOffline(userId) {
  if (!io || userId == null) return;
  const k = uidKey(userId);
  const ids = [...(userSocketIds.get(k) || [])];
  userSocketIds.delete(k);
  notifyMatchesPresence(k, false).catch((e) =>
    console.error("presence force offline notify:", e)
  );
  const sockMap = io.sockets?.sockets;
  if (!sockMap) return;
  for (const sid of ids) {
    const sock = sockMap.get(sid);
    if (sock) sock.disconnect(true);
  }
}

export const initializeSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const userId = socket.handshake.auth?.userId;
    if (!userId) return next(new Error("Invalid user ID"));

    socket.userId = uidKey(userId);
    next();
  });

  io.on("connection", async (socket) => {
    const uid = socket.userId;
    socket.join(`user:${uid}`);

    addUserSocket(uid, socket.id);

    try {
      await notifyMatchesPresence(uid, true);
    } catch (e) {
      console.error("presence notify online:", e);
    }

    setImmediate(async () => {
      try {
        const snapshot = await onlineAmongMatches(uid);
        socket.emit("presence:snapshot", { onlineUserIds: snapshot });
      } catch (e) {
        console.error("presence snapshot push:", e);
      }
    });

    socket.on("presence:requestSnapshot", async () => {
      try {
        const snapshot = await onlineAmongMatches(uid);
        socket.emit("presence:snapshot", { onlineUserIds: snapshot });
      } catch (e) {
        console.error("presence snapshot:", e);
      }
    });

    socket.on("disconnect", async () => {
      socket.leave(`user:${uid}`);
      const { newCount: remaining } = removeUserSocket(uid, socket.id);
      if (remaining === 0) {
        try {
          await notifyMatchesPresence(uid, false);
        } catch (e) {
          console.error("presence notify offline:", e);
        }
      }
    });
  });
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
};

export const emitToUser = (userId, event, data) => {
  if (!io) return;
  io.to(`user:${uidKey(userId)}`).emit(event, data);
};

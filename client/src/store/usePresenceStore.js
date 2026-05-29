import { create } from "zustand";

export const usePresenceStore = create((set) => ({
  onlineByUserId: {},

  applySnapshot: (onlineUserIds) =>
    set(() => {
      const onlineByUserId = {};
      for (const id of onlineUserIds || []) {
        onlineByUserId[String(id)] = true;
      }
      return { onlineByUserId };
    }),

  setOnline: (userId, online) =>
    set((state) => {
      const k = String(userId);
      const next = { ...state.onlineByUserId };
      if (online) next[k] = true;
      else delete next[k];
      return { onlineByUserId: next };
    }),

  reset: () => set({ onlineByUserId: {} }),
}));

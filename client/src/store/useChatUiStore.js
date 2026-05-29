import { create } from "zustand";

export const useChatUiStore = create((set) => ({
  activePartnerId: null,
  unreadByPartnerId: {},

  setActivePartnerId: (id) =>
    set({ activePartnerId: id == null ? null : String(id) }),

  clearUnread: (partnerId) => {
    const key = String(partnerId);
    set((state) => {
      if (!state.unreadByPartnerId[key]) return state;
      const next = { ...state.unreadByPartnerId };
      delete next[key];
      return { unreadByPartnerId: next };
    });
  },

  incrementUnread: (partnerId) => {
    const key = String(partnerId);
    set((state) => ({
      unreadByPartnerId: {
        ...state.unreadByPartnerId,
        [key]: (state.unreadByPartnerId[key] || 0) + 1,
      },
    }));
  },

  reset: () => set({ activePartnerId: null, unreadByPartnerId: {} }),
}));

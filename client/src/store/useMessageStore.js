import { create } from "zustand";
import { axiosInstance } from "../lib/axios";
import { getSocket } from "../socket/socket.client";
import { useAuthStore } from "./useAuthStore";
import { useChatUiStore } from "./useChatUiStore";
import { useMatchStore } from "./useMatchStore";
import toast from "react-hot-toast";

function snippetPreview(text, maxLen = 72) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  return s.length <= maxLen ? s : `${s.slice(0, maxLen).trim()}…`;
}

export const useMessageStore = create((set) => ({
  messages: [],
  loading: true,

  sendMessage: async (receiverId, content, meta) => {
    const tempId = Date.now();
    try {
      const isGeneratedTopic = Boolean(meta?.isGeneratedTopic);
      const generatedTopicCategory =
        typeof meta?.generatedTopicCategory === "string"
          ? meta.generatedTopicCategory
          : "";

      const payload = {
        receiverId,
        content,
        isGeneratedTopic,
        generatedTopicCategory: isGeneratedTopic ? generatedTopicCategory : "",
      };
      if (
        isGeneratedTopic &&
        meta?.topicGenerationId &&
        meta?.topicItemId
      ) {
        payload.topicGenerationId = meta.topicGenerationId;
        payload.topicItemId = meta.topicItemId;
      }

      const createdAt = new Date().toISOString();
      set((state) => ({
        messages: [
          ...state.messages,
          {
            _id: tempId,
            sender: useAuthStore.getState().authUser._id,
            content,
            isGeneratedTopic,
            generatedTopicCategory: isGeneratedTopic ? generatedTopicCategory : "",
            topicGenerationId: meta?.topicGenerationId ?? null,
            topicItemId: meta?.topicItemId ?? null,
            createdAt,
          },
        ],
      }));
      const res = await axiosInstance.post("/messages/send", payload);
      const saved = res.data.message;
      set((state) => ({
        messages: state.messages.map((m) =>
          m._id === tempId ? saved : m
        ),
      }));
      return saved;
    } catch (error) {
      set((state) => ({
        messages: state.messages.filter((m) => m._id !== tempId),
      }));
      toast.error(error.response?.data?.message || "Something went wrong");
      return null;
    }
  },

  getMessages: async (userId) => {
    try {
      set({ loading: true });
      const res = await axiosInstance.get(`/messages/conversation/${userId}`);
      set({ messages: res.data.messages });
    } catch (error) {
      console.log(error);
      set({ messages: [] });
    } finally {
      set({ loading: false });
    }
  },

  subscribeToMessages: () => {
    const socket = getSocket();

    const onNewMessage = ({ message }) => {
      const authUser = useAuthStore.getState().authUser;
      if (!authUser) return;

      const me = String(authUser._id);
      const sender = String(message.sender);
      const receiver = String(message.receiver);

      if (receiver !== me) return;

      const partnerId = sender;
      const activeId = useChatUiStore.getState().activePartnerId;

      if (activeId && String(activeId) === partnerId) {
        set((state) => ({ messages: [...state.messages, message] }));
        return;
      }

      useChatUiStore.getState().incrementUnread(partnerId);

      const matches = useMatchStore.getState().matches;
      const partner = matches.find((m) => String(m._id) === partnerId);
      const name = partner?.name || "Someone";
      const preview = snippetPreview(message.content);

      toast(`${name}: ${preview || "New message"}`, {
        icon: "💬",
        duration: 4000,
      });
    };

    socket.off("newMessage");
    socket.on("newMessage", onNewMessage);
  },

  unsubscribeFromMessages: () => {
    const socket = getSocket();
    socket.off("newMessage");
  },
}));

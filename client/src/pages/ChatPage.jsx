import { useCallback, useEffect, useRef, useState } from "react";
import { Header } from "../components/Header";
import { useAuthStore } from "../store/useAuthStore";
import { useChatUiStore } from "../store/useChatUiStore";
import { usePresenceStore } from "../store/usePresenceStore";
import { useMessageStore } from "../store/useMessageStore";
import { useMatchStore } from "../store/useMatchStore";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  Ban,
  History,
  Loader,
  UserX,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import MessageInput from "../components/MessageInput";
import ChatTopicPanelBody from "../components/ChatTopicPanelBody";
import PresenceDot from "../components/PresenceDot";
import { getCountryNameByCode } from "../lib/countries";
import { getTopInterestTags } from "../lib/profileInterests";
import { axiosInstance } from "../lib/axios";
import { formatMessageTime } from "../lib/formatMessageTime";
import { formatRetryAfterSeconds } from "../lib/formatRetryAfter";
import {
  TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS,
  TOPIC_HISTORY_PAGE_SIZE,
} from "../config/topicHistoryLimits.js";
import { requestPresenceSnapshot } from "../socket/socket.client";

const TOPIC_LANG_STORAGE_KEY = "loveloom_topic_generation_language";

function readStoredTopicLanguage() {
  try {
    return localStorage.getItem(TOPIC_LANG_STORAGE_KEY) === "uk" ? "uk" : "en";
  } catch {
    return "en";
  }
}

const ChatPage = () => {
  const { getMyMatches, matches, isLoadingMyMatches } = useMatchStore();
  const {
    messages,
    getMessages,
    sendMessage,
  } = useMessageStore();
  const { authUser } = useAuthStore();

  const { id } = useParams();
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const [countryName, setCountryName] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [topicCategory, setTopicCategory] = useState("");
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [topics, setTopics] = useState([]);
  const [generationId, setGenerationId] = useState("");
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicsError, setTopicsError] = useState("");
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [topicPanelTab, setTopicPanelTab] = useState("suggestions");
  const [topicHistory, setTopicHistory] = useState([]);
  const topicHistoryRef = useRef([]);
  const [topicHistoryLoading, setTopicHistoryLoading] = useState(false);
  const [topicHistoryLoadingMore, setTopicHistoryLoadingMore] = useState(false);
  const [topicHistoryHasMore, setTopicHistoryHasMore] = useState(false);
  const [topicLanguage, setTopicLanguage] = useState(readStoredTopicLanguage);
  const scrollToBottom = (behavior = "auto") => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  const match = matches.find((m) => m?._id === id);
  const partnerOnline = usePresenceStore((s) =>
    Boolean(id && s.onlineByUserId[String(id)])
  );
  const navigate = useNavigate();
  const handleBlockUser = () => {
    navigate(`/report/${match?._id}`);
  };
  useEffect(() => {
    if (!authUser || !id) return;
    useChatUiStore.getState().setActivePartnerId(id);
    useChatUiStore.getState().clearUnread(id);
    getMyMatches();
    getMessages(id);
    requestPresenceSnapshot();
  }, [authUser, id, getMyMatches, getMessages]);

  useEffect(() => {
    return () => {
      useChatUiStore.getState().setActivePartnerId(null);
    };
  }, []);
  useEffect(() => {
    requestAnimationFrame(() => scrollToBottom("auto"));
  }, [messages]);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const code = match?.location?.countryCode;
      if (!code) {
        if (isMounted) setCountryName("");
        return;
      }
      const name = await getCountryNameByCode(code);
      if (isMounted) setCountryName(name);
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [match?._id, match?.location?.countryCode]);

  useEffect(() => {
    try {
      localStorage.setItem(TOPIC_LANG_STORAGE_KEY, topicLanguage);
    } catch {
      /* ignore */
    }
  }, [topicLanguage]);

  useEffect(() => {
    topicHistoryRef.current = topicHistory;
  }, [topicHistory]);

  const loadTopicHistory = useCallback(async (append = false) => {
    if (!match?._id) return;
    const prevLen = append ? topicHistoryRef.current.length : 0;
    const room = Math.max(0, TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS - prevLen);
    if (append && room === 0) return;

    if (append) setTopicHistoryLoadingMore(true);
    else setTopicHistoryLoading(true);
    try {
      const limit = Math.min(TOPIC_HISTORY_PAGE_SIZE, Math.max(1, room));
      const res = await axiosInstance.get(`/topics/history/${match._id}`, {
        params: { skip: prevLen, limit },
      });
      let next = res.data.generations || [];
      next = next.slice(0, room);
      const newTotal = prevLen + next.length;
      setTopicHistory((p) =>
        append
          ? [...p, ...next].slice(0, TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS)
          : next.slice(0, TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS)
      );
      setTopicHistoryHasMore(
        Boolean(res.data.hasMore) && newTotal < TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS
      );
    } catch {
      if (!append) {
        setTopicHistory([]);
        setTopicHistoryHasMore(false);
      }
    } finally {
      setTopicHistoryLoading(false);
      setTopicHistoryLoadingMore(false);
    }
  }, [match?._id]);

  useEffect(() => {
    setTopicHistory([]);
    setTopicHistoryHasMore(false);
  }, [id]);

  useEffect(() => {
    if (!topicsOpen || topicPanelTab !== "history" || !match?._id) return;
    loadTopicHistory();
  }, [topicsOpen, topicPanelTab, match?._id, loadTopicHistory]);

  const submitTopicFeedback = async (genId, itemId, feedback) => {
    try {
      const res = await axiosInstance.patch(
        `/topics/generations/${genId}/items/${itemId}/feedback`,
        { feedback }
      );
      const ti = res.data.topicItem;
      const patchRow = (row) =>
        String(row._id) !== String(itemId)
          ? row
          : {
              ...row,
              feedback: ti.feedback,
              feedbackAt: ti.feedbackAt,
              categories: ti.categories ?? row.categories,
              interestTags: ti.interestTags ?? row.interestTags,
            };
      setTopics((prev) => prev.map(patchRow));
      setTopicHistory((prev) =>
        prev.map((g) =>
          String(g._id) !== String(genId)
            ? g
            : { ...g, topics: g.topics.map(patchRow) }
        )
      );
    } catch (e) {
      toast.error(
        e?.response?.data?.message || "Could not save topic feedback"
      );
    }
  };

  const generateTopics = async () => {
    try {
      setTopicsLoading(true);
      setTopicsError("");
      setTopics([]);
      setGenerationId("");
      const payload = {
        otherUserId: match._id,
        language: topicLanguage,
      };
      if (topicCategory) payload.category = topicCategory;

      const res = await axiosInstance.post("/topics/generate", payload);
      setGenerationId(res.data.generationId ? String(res.data.generationId) : "");
      setTopics(Array.isArray(res.data.topics) ? res.data.topics : []);
      if (topicPanelTab === "history") await loadTopicHistory();
    } catch (e) {
      setTopics([]);
      setGenerationId("");
      const retryAfterSeconds = e?.response?.data?.retryAfterSeconds;
      if (e?.response?.status === 429 && Number.isFinite(Number(retryAfterSeconds))) {
        const waitLabel = formatRetryAfterSeconds(retryAfterSeconds);
        setTopicsError(
          waitLabel
            ? `Topic generation limit reached. Try again in ${waitLabel}.`
            : "Topic generation limit reached. Please try again later."
        );
      } else {
        setTopicsError(
          e?.response?.data?.message || "Failed to generate topic suggestions"
        );
      }
    } finally {
      setTopicsLoading(false);
    }
  };

  if (isLoadingMyMatches) return <LoadingMessagesUI />;
  if (!match) return <MatchNotFound />;

  return (
    <div className="flex flex-col h-[100dvh] bg-gray-100 bg-opacity-50 overflow-hidden">
      <Header />
      <div className="flex-1 min-h-0 w-full max-w-6xl mx-auto px-2 py-2 sm:p-4 md:p-6 lg:p-8 overflow-hidden">
        <div
          className={`grid grid-cols-1 gap-2 md:gap-4 items-stretch h-full min-h-0 ${
            topicsOpen ? "lg:grid-cols-[1fr_420px]" : "lg:grid-cols-1"
          }`}
        >
          {/* LEFT: CHAT */}
          <div className="flex flex-col h-full min-h-0">
            <div className="mb-2 lg:mb-4 shrink-0 rounded-lg border border-gray-100 bg-white p-2 shadow-sm lg:border-0 lg:p-3 lg:shadow">
              <div className="flex items-start gap-2 lg:gap-3">
                <img
                  src={match.image || "/avatar.png"}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-full border-2 border-pink-300 object-cover lg:h-12 lg:w-12"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate text-base font-semibold leading-tight text-gray-800 lg:text-xl">
                      {match.name}
                    </h2>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <PresenceDot
                        online={partnerOnline}
                        className="h-2.5 w-2.5 lg:h-3 lg:w-3"
                      />
                      <span
                        className={`text-[11px] font-medium uppercase tracking-wide lg:text-xs ${
                          partnerOnline ? "text-emerald-600" : "text-gray-400"
                        }`}
                      >
                        {partnerOnline ? "Online" : "Offline"}
                      </span>
                    </span>
                  </div>
                  {(countryName || match.profileInterests) && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-gray-500 lg:text-xs">
                      {[
                        countryName || null,
                        match.profileInterests
                          ? getTopInterestTags(match.profileInterests, 4)
                              .map((t) => t.replaceAll("_", " "))
                              .join(" • ")
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 lg:gap-2 lg:justify-between lg:mt-3">
                <button
                  type="button"
                  onClick={handleBlockUser}
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-red-500 px-2 py-1.5 text-xs font-medium text-white hover:bg-red-600 lg:gap-2 lg:rounded-lg lg:px-3 lg:py-2 lg:text-sm"
                  title="Block user"
                >
                  <Ban size={16} className="lg:w-5 lg:h-5 shrink-0" aria-hidden />
                  <span>Block</span>
                </button>

                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5 lg:flex-none lg:gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTopicsOpen(true);
                      setTopicPanelTab("history");
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs font-medium text-gray-800 hover:border-purple-400 hover:bg-purple-50/60 lg:gap-2 lg:rounded-lg lg:px-4 lg:py-2 lg:text-sm"
                    title="Topic generation history"
                  >
                    <History size={16} className="shrink-0 text-purple-600 lg:w-[18px] lg:h-[18px]" aria-hidden />
                    <span className="hidden sm:inline">Generation history</span>
                    <span className="sm:hidden">History</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setTopicsOpen((v) => {
                        const next = !v;
                        if (next) setTopicPanelTab("suggestions");
                        return next;
                      })
                    }
                    className={`inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-xs font-semibold transition lg:rounded-lg lg:px-4 lg:py-2 lg:text-sm ${
                      topicsOpen
                        ? "border border-purple-300 bg-white text-purple-700 hover:bg-purple-50"
                        : "bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600"
                    }`}
                    title={topicsOpen ? "Hide topic suggestions" : "Show topic suggestions"}
                  >
                    <span className="hidden sm:inline">
                      {topicsOpen ? "Hide topic suggestions" : "Show topic suggestions"}
                    </span>
                    <span className="sm:hidden">{topicsOpen ? "Hide topics" : "Topics"}</span>
                  </button>
                </div>
              </div>
            </div>

            <div
              style={{
                overflowY: "auto",
                scrollbarWidth: "none",
                msOverflowStyle: "none",
              }}
              ref={messagesContainerRef}
              className="mt-0 flex-1 min-h-0 overflow-y-auto rounded-lg bg-white p-3 shadow sm:p-4 lg:mt-0 lg:shadow"
            >
              {messages.length === 0 ? (
                <p className="text-center text-gray-500 py-8">
                  Start your conversation with {match.name}
                </p>
              ) : (
                messages.map((msg) => {
                  const sentAtLabel = formatMessageTime(msg.createdAt);
                  return (
                  <div
                    key={msg._id}
                    className={`mb-3 ${
                      msg.sender === authUser._id ? "text-right" : "text-left"
                    }`}
                  >
                    <div
                      className={`relative inline-block p-3 rounded-lg max-w-xs lg:max-w-md text-left ${
                        msg.isGeneratedTopic
                          ? "bg-sky-100 text-gray-900 border border-sky-200"
                          : msg.sender === authUser._id
                            ? "bg-red-100 text-gray-800"
                            : "bg-gray-200 text-gray-800"
                      }`}
                    >
                      {msg.isGeneratedTopic && (
                        <div className="absolute top-2 right-2 text-[10px] uppercase tracking-wider text-sky-700 font-semibold">
                          Generated topic
                        </div>
                      )}
                      <div className={msg.isGeneratedTopic ? "pt-4" : ""}>
                        <div className="break-words whitespace-pre-wrap">
                          {msg.content}
                        </div>
                        {sentAtLabel ? (
                          <div
                            className={`mt-1.5 text-[11px] text-gray-500 tabular-nums ${
                              msg.sender === authUser._id ? "text-right" : "text-left"
                            }`}
                          >
                            {sentAtLabel}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <MessageInput
              match={match}
              value={draftMessage}
              onChange={setDraftMessage}
              onSend={(text) => void sendMessage(match._id, text)}
            />
          </div>

          {/* Topic panel */}
          {topicsOpen && (
            <div className="hidden lg:flex flex-col min-h-0 bg-white rounded-lg shadow p-4 lg:sticky lg:top-6 overflow-y-auto no-scrollbar">
              <ChatTopicPanelBody
                topicPanelTab={topicPanelTab}
                setTopicPanelTab={setTopicPanelTab}
                topicHistory={topicHistory}
                topicHistoryLoading={topicHistoryLoading}
                topicHistoryLoadingMore={topicHistoryLoadingMore}
                topicHistoryHasMore={topicHistoryHasMore}
                onLoadMoreHistory={() => loadTopicHistory(true)}
                onFeedback={submitTopicFeedback}
                matchId={match._id}
                sendMessage={sendMessage}
                setDraftMessage={setDraftMessage}
                generationId={generationId}
                topicCategory={topicCategory}
                setTopicCategory={setTopicCategory}
                categoryPickerOpen={categoryPickerOpen}
                setCategoryPickerOpen={setCategoryPickerOpen}
                topicLanguage={topicLanguage}
                setTopicLanguage={setTopicLanguage}
                topicsLoading={topicsLoading}
                topicsError={topicsError}
                topics={topics}
                generateTopics={generateTopics}
                setTopics={setTopics}
                setTopicHistory={setTopicHistory}
              />
            </div>
          )}
        </div>

        {topicsOpen && (
          <div className="lg:hidden fixed inset-0 z-30 flex flex-col pointer-events-none">
            <button
              type="button"
              className="flex-1 min-h-0 w-full bg-black/40 pointer-events-auto border-0 p-0 m-0 cursor-default"
              aria-label="Close topic suggestions"
              onClick={() => setTopicsOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="topic-sheet-title"
              className="pointer-events-auto flex flex-col rounded-t-2xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.12)] border-t border-gray-200 max-h-[88dvh] min-h-0"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-2 border-b border-gray-100">
                <h2 id="topic-sheet-title" className="text-base font-semibold text-gray-900">
                  Generation panel
                </h2>
                <button
                  type="button"
                  onClick={() => setTopicsOpen(false)}
                  className="p-2 rounded-full text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-400"
                  aria-label="Close"
                >
                  <X size={22} />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 min-h-0 px-4 pt-2 no-scrollbar pb-[max(1rem,env(safe-area-inset-bottom))]">
                <ChatTopicPanelBody
                  topicPanelTab={topicPanelTab}
                  setTopicPanelTab={setTopicPanelTab}
                  topicHistory={topicHistory}
                  topicHistoryLoading={topicHistoryLoading}
                  topicHistoryLoadingMore={topicHistoryLoadingMore}
                  topicHistoryHasMore={topicHistoryHasMore}
                  onLoadMoreHistory={() => loadTopicHistory(true)}
                  onFeedback={submitTopicFeedback}
                  matchId={match._id}
                  sendMessage={sendMessage}
                  setDraftMessage={setDraftMessage}
                  generationId={generationId}
                  topicCategory={topicCategory}
                  setTopicCategory={setTopicCategory}
                  categoryPickerOpen={categoryPickerOpen}
                  setCategoryPickerOpen={setCategoryPickerOpen}
                  topicLanguage={topicLanguage}
                  setTopicLanguage={setTopicLanguage}
                  topicsLoading={topicsLoading}
                  topicsError={topicsError}
                  topics={topics}
                  generateTopics={generateTopics}
                  setTopics={setTopics}
                  setTopicHistory={setTopicHistory}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatPage;

const MatchNotFound = () => (
  <div className="h-screen flex flex-col items-center justify-center bg-gray-100 bg-opacity-50 bg-dot-pattern">
    <div className="bg-white p-8 rounded-lg shadow-md text-center">
      <UserX size={64} className="mx-auto text-red-500 mb-4" />
      <h2 className="text-2xl font-semibold text-gray-800 mb-2">
        Match Not Found
      </h2>
      <p className="text-gray-600">
        Oops! It seems this match doesn&apos;t exist or has been removed.
      </p>
      <Link
        to="/"
        className="mt-6 px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 transition-colors 
				focus:outline-none focus:ring-2 focus:ring-red-300 inline-block"
      >
        Go Back To Home
      </Link>
    </div>
  </div>
);

const LoadingMessagesUI = () => (
  <div className="h-screen flex flex-col items-center justify-center bg-gray-100 bg-opacity-50">
    <div className="bg-white p-8 rounded-lg shadow-md text-center">
      <Loader size={48} className="mx-auto text-red-500 animate-spin mb-4" />
      <h2 className="text-2xl font-semibold text-gray-800 mb-2">
        Loading Chat
      </h2>
      <p className="text-gray-600">
        Please wait while we fetch your conversation...
      </p>
      <div className="mt-6 flex justify-center space-x-2">
        <div
          className="w-3 h-3 bg-red-500 rounded-full animate-bounce"
          style={{ animationDelay: "0s" }}
        ></div>
        <div
          className="w-3 h-3 bg-red-500 rounded-full animate-bounce"
          style={{ animationDelay: "0.2s" }}
        ></div>
        <div
          className="w-3 h-3 bg-red-500 rounded-full animate-bounce"
          style={{ animationDelay: "0.4s" }}
        ></div>
      </div>
    </div>
  </div>
);

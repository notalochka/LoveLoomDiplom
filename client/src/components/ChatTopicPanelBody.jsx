import {
  ChevronDown,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import TopicHistoryPanel from "./TopicHistoryPanel";
import TopicItemMeta from "./TopicItemMeta";

const TOPIC_CATEGORIES = [
  "icebreakers",
  "hobbies",
  "travel",
  "movies_tv",
  "music",
  "books",
  "food",
  "sports",
  "gaming",
  "pets",
  "career",
  "humor",
  "deep_questions",
  "dating",
];

/**
 * Shared inner content for topic suggestions / history (desktop column + mobile sheet).
 */
export default function ChatTopicPanelBody({
  topicPanelTab,
  setTopicPanelTab,
  topicHistory,
  topicHistoryLoading,
  topicHistoryLoadingMore,
  topicHistoryHasMore,
  onLoadMoreHistory,
  onFeedback,
  matchId,
  sendMessage,
  setDraftMessage,
  generationId,
  topicCategory,
  setTopicCategory,
  categoryPickerOpen,
  setCategoryPickerOpen,
  topicLanguage,
  setTopicLanguage,
  topicsLoading,
  topicsError,
  topics,
  generateTopics,
  setTopics,
  setTopicHistory,
}) {
  return (
    <>
      <nav
        className="grid grid-cols-2 shrink-0 mb-3 border-b border-gray-200 w-full"
        aria-label="Topic suggestions and history"
      >
        <button
          type="button"
          onClick={() => setTopicPanelTab("suggestions")}
          className={`w-full pb-2.5 text-sm font-medium transition-colors border-b-2 -mb-px text-center ${
            topicPanelTab === "suggestions"
              ? "text-purple-700 border-purple-600"
              : "text-gray-500 border-transparent hover:text-gray-800"
          }`}
        >
          Suggestions
        </button>
        <button
          type="button"
          onClick={() => setTopicPanelTab("history")}
          className={`w-full pb-2.5 text-sm font-medium transition-colors border-b-2 -mb-px text-center ${
            topicPanelTab === "history"
              ? "text-purple-700 border-purple-600"
              : "text-gray-500 border-transparent hover:text-gray-800"
          }`}
        >
          History
        </button>
      </nav>

      {topicPanelTab === "history" ? (
        <TopicHistoryPanel
          generations={topicHistory}
          loading={topicHistoryLoading}
          loadingMore={topicHistoryLoadingMore}
          hasMore={topicHistoryHasMore}
          onLoadMore={onLoadMoreHistory}
          onFeedback={onFeedback}
          onInsert={(text) => setDraftMessage(text)}
          onSendGenerated={async ({
            text,
            topicGenerationId,
            topicItemId,
            category,
          }) => {
            const saved = await sendMessage(matchId, text, {
              isGeneratedTopic: true,
              generatedTopicCategory: category || "",
              topicGenerationId,
              topicItemId,
            });
            if (!saved) return;
            setTopicHistory((prev) =>
              prev.map((g) => {
                if (String(g._id) !== String(topicGenerationId)) return g;
                return {
                  ...g,
                  topics: g.topics.map((row) =>
                    String(row._id) === String(topicItemId)
                      ? {
                          ...row,
                          usedAt: saved.createdAt,
                          messageId: saved._id,
                        }
                      : row
                  ),
                };
              })
            );
            if (String(generationId) === String(topicGenerationId)) {
              setTopics((prev) =>
                prev.map((row) =>
                  String(row._id) === String(topicItemId)
                    ? {
                        ...row,
                        usedAt: saved.createdAt,
                        messageId: saved._id,
                      }
                    : row
                )
              );
            }
          }}
        />
      ) : (
        <>
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-xs font-medium text-gray-600 mb-2">
                Topic category{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-expanded={categoryPickerOpen}
                  aria-haspopup="listbox"
                  onClick={() => setCategoryPickerOpen((v) => !v)}
                  className={`flex flex-1 min-w-0 sm:min-w-[200px] items-center justify-between gap-2 px-3 py-2 rounded-lg border text-sm text-left transition bg-white focus:outline-none focus:ring-2 focus:ring-purple-400 ${
                    categoryPickerOpen
                      ? "border-purple-400 bg-purple-50 text-purple-900"
                      : "border-gray-200 text-gray-800 hover:border-purple-300"
                  }`}
                >
                  <span className="truncate">
                    {topicCategory
                      ? topicCategory.replaceAll("_", " ")
                      : "Any topic"}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${
                      categoryPickerOpen ? "rotate-180 text-purple-600" : ""
                    }`}
                    aria-hidden
                  />
                </button>
                {topicCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setTopicCategory("");
                      setCategoryPickerOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:border-purple-400 hover:bg-gray-50 shrink-0"
                    title="Clear category"
                  >
                    Clear
                  </button>
                )}
              </div>
              {categoryPickerOpen && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {TOPIC_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setTopicCategory(c);
                        setCategoryPickerOpen(false);
                      }}
                      className={`px-3 py-1.5 rounded-full text-sm border transition ${
                        topicCategory === c
                          ? "text-white border-transparent bg-gradient-to-r from-purple-500 to-blue-500"
                          : "bg-white text-gray-700 border-gray-200 hover:border-purple-400"
                      }`}
                    >
                      {c.replaceAll("_", " ")}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-gray-600 mb-2">
                Generation language
              </p>
              <div
                className="flex rounded-lg border border-gray-200 p-0.5 bg-gray-100/70 w-full"
                role="group"
                aria-label="Generation language"
              >
                <button
                  type="button"
                  disabled={topicsLoading}
                  title="English"
                  aria-pressed={topicLanguage === "en"}
                  aria-label="Generate topics in English"
                  onClick={() => setTopicLanguage("en")}
                  className={`flex-1 py-2 rounded-md text-sm font-medium transition ${
                    topicLanguage === "en"
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  } disabled:opacity-50`}
                >
                  EN
                </button>
                <button
                  type="button"
                  disabled={topicsLoading}
                  title="Українська"
                  aria-pressed={topicLanguage === "uk"}
                  aria-label="Generate topics in Ukrainian"
                  onClick={() => setTopicLanguage("uk")}
                  className={`flex-1 py-2 rounded-md text-sm font-medium transition ${
                    topicLanguage === "uk"
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  } disabled:opacity-50`}
                >
                  UA
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={generateTopics}
              disabled={topicsLoading}
              className="w-full py-3 rounded-xl text-white text-base font-semibold tracking-tight transition disabled:opacity-60 shadow-md shadow-purple-500/25 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 hover:shadow-lg hover:shadow-purple-500/30"
            >
              {topicsLoading
                ? "Generating..."
                : topics.length
                  ? "Regenerate suggestions"
                  : "Generate suggestions"}
            </button>
          </div>

          {topicsError && (
            <p className="mt-3 text-sm text-red-600">{topicsError}</p>
          )}

          {topicsLoading && (
            <div className="mt-4 border border-gray-200 rounded-lg p-4">
              <p className="text-sm text-gray-700 font-medium">
                Generating topic suggestions…
              </p>
              <p className="text-xs text-gray-500 mt-1">
                This may take a little time depending on model load. Please wait.
              </p>
              <div className="mt-4 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-gradient-to-r from-gray-100 to-gray-200 animate-pulse"
                  />
                ))}
              </div>
            </div>
          )}

          {!topicsLoading && topics.length > 0 && generationId && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Latest generation
              </p>
              {topics.map((t) => {
                const used = Boolean(t.usedAt || t.messageId);
                return (
                  <div
                    key={`${generationId}-${t._id}`}
                    className="flex flex-col gap-2 border border-gray-200 rounded-lg p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm text-gray-800">{t.text}</div>
                        <div className="mt-1">
                          <TopicItemMeta topic={t} used={used} />
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Like"
                          aria-label="Like topic"
                          className={`p-2 rounded-md border text-sm ${
                            t.feedback === "like"
                              ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                              : "border-gray-200 hover:border-purple-400"
                          }`}
                          onClick={() =>
                            onFeedback(
                              generationId,
                              t._id,
                              t.feedback === "like" ? null : "like"
                            )
                          }
                        >
                          <ThumbsUp size={16} />
                        </button>
                        <button
                          type="button"
                          title="Dislike"
                          aria-label="Dislike topic"
                          className={`p-2 rounded-md border text-sm ${
                            t.feedback === "dislike"
                              ? "border-rose-400 bg-rose-50 text-rose-800"
                              : "border-gray-200 hover:border-purple-400"
                          }`}
                          onClick={() =>
                            onFeedback(
                              generationId,
                              t._id,
                              t.feedback === "dislike" ? null : "dislike"
                            )
                          }
                        >
                          <ThumbsDown size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                      <button
                        type="button"
                        className="px-3 py-1 rounded-md border border-gray-200 text-sm hover:border-purple-400"
                        onClick={() => setDraftMessage(t.text)}
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        disabled={used}
                        className="px-3 py-1 rounded-md text-white text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none"
                        onClick={async () => {
                          const saved = await sendMessage(matchId, t.text, {
                            isGeneratedTopic: true,
                            generatedTopicCategory: t.category || "",
                            topicGenerationId: generationId,
                            topicItemId: t._id,
                          });
                          if (saved) {
                            setTopics((prev) =>
                              prev.map((row) =>
                                String(row._id) === String(t._id)
                                  ? {
                                      ...row,
                                      usedAt: saved.createdAt,
                                      messageId: saved._id,
                                    }
                                  : row
                              )
                            );
                            setTopicHistory((prev) =>
                              prev.map((g) => {
                                if (String(g._id) !== String(generationId))
                                  return g;
                                return {
                                  ...g,
                                  topics: g.topics.map((row) =>
                                    String(row._id) === String(t._id)
                                      ? {
                                          ...row,
                                          usedAt: saved.createdAt,
                                          messageId: saved._id,
                                        }
                                      : row
                                  ),
                                };
                              })
                            );
                          }
                        }}
                      >
                        Send
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}

import { useMemo, useState } from "react";
import { Loader, ThumbsDown, ThumbsUp } from "lucide-react";
import { displayTopicCategories } from "../lib/topicDisplay";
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

function generationLanguage(gen) {
  return gen.language === "uk" ? "uk" : "en";
}

function topicMatchesFilters(topic, gen, f) {
  const q = f.search.trim().toLowerCase();
  if (q && !String(topic.text || "").toLowerCase().includes(q)) return false;
  if (f.usedOnly && !(topic.usedAt || topic.messageId)) return false;
  if (f.likedOnly && topic.feedback !== "like") return false;
  if (f.category) {
    const cats = displayTopicCategories(topic);
    if (!cats.includes(f.category)) return false;
  }
  if (f.language !== "all" && generationLanguage(gen) !== f.language)
    return false;
  return true;
}

/**
 * @param {{
 *   generations: Array<Record<string, unknown>>,
 *   loading: boolean,
 *   loadingMore?: boolean,
 *   hasMore?: boolean,
 *   onLoadMore?: () => void | Promise<void>,
 *   onFeedback: (genId: string, itemId: string, feedback: string | null) => Promise<void>,
 *   onInsert: (text: string) => void,
 *   onSendGenerated: (args: { text: string, topicGenerationId: string, topicItemId: string, category: string }) => Promise<void>,
 * }} props
 */
export default function TopicHistoryPanel({
  generations,
  loading,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  onFeedback,
  onInsert,
  onSendGenerated,
}) {
  const [filters, setFilters] = useState({
    search: "",
    usedOnly: false,
    likedOnly: false,
    category: "",
    language: "all",
  });

  const filteredGenerations = useMemo(() => {
    return generations
      .map((gen) => ({
        ...gen,
        topics: (gen.topics || []).filter((t) =>
          topicMatchesFilters(t, gen, filters)
        ),
      }))
      .filter((gen) => gen.topics.length > 0);
  }, [generations, filters]);

  const clearFilters = () =>
    setFilters({
      search: "",
      usedOnly: false,
      likedOnly: false,
      category: "",
      language: "all",
    });

  return (
    <div className="flex flex-col gap-3 min-h-0">
      <div className="space-y-3 shrink-0 border-b border-gray-100 pb-3">
        <input
          type="search"
          placeholder="Search topics…"
          value={filters.search}
          onChange={(e) =>
            setFilters((f) => ({ ...f, search: e.target.value }))
          }
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
        />
        <div className="grid grid-cols-1 gap-2">
          <select
            value={filters.category}
            onChange={(e) =>
              setFilters((f) => ({ ...f, category: e.target.value }))
            }
            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-purple-400"
          >
            <option value="">All categories</option>
            {TOPIC_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <select
            value={filters.language}
            onChange={(e) =>
              setFilters((f) => ({ ...f, language: e.target.value }))
            }
            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-purple-400"
          >
            <option value="all">All languages</option>
            <option value="en">EN</option>
            <option value="uk">UA</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-2 items-center text-xs text-gray-700">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.usedOnly}
              onChange={(e) =>
                setFilters((f) => ({ ...f, usedOnly: e.target.checked }))
              }
              className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            Used only
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.likedOnly}
              onChange={(e) =>
                setFilters((f) => ({ ...f, likedOnly: e.target.checked }))
              }
              className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
            />
            Liked only
          </label>
          <button
            type="button"
            onClick={clearFilters}
            className="ml-auto text-purple-700 font-medium hover:text-purple-900"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2 text-gray-500">
            <Loader size={28} className="animate-spin text-purple-500" />
            <span className="text-sm">Loading history…</span>
          </div>
        ) : generations.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            No generations yet. Switch to Suggestions and generate a batch.
          </p>
        ) : filteredGenerations.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            Nothing matches filters.
          </p>
        ) : (
          <>
            <p className="text-[11px] text-gray-500">
              {filteredGenerations.length} batch
              {filteredGenerations.length !== 1 ? "es" : ""} ·{" "}
              {filteredGenerations.reduce((n, g) => n + g.topics.length, 0)}{" "}
              topics
            </p>
            {filteredGenerations.map((gen) => (
              <div
                key={gen._id}
                className="rounded-lg border border-gray-100 bg-gray-50/90 p-2.5"
              >
                <div className="text-[10px] text-gray-500 mb-2 flex flex-wrap gap-x-1.5 gap-y-0.5">
                  <span>
                    {gen.createdAt
                      ? new Date(gen.createdAt).toLocaleString()
                      : ""}
                  </span>
                  <span>· {generationLanguage(gen) === "uk" ? "UA" : "EN"}</span>
                  {gen.batchCategory ? (
                    <span>
                      · {String(gen.batchCategory).replaceAll("_", " ")}
                    </span>
                  ) : (
                    <span>· auto</span>
                  )}
                </div>
                <div className="space-y-2">
                  {gen.topics.map((t) => {
                    const used = Boolean(t.usedAt || t.messageId);
                    return (
                      <div
                        key={t._id}
                        className="rounded-md border border-gray-200 bg-white p-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-gray-800 leading-snug">
                              {t.text}
                            </p>
                            <div className="mt-1">
                              <TopicItemMeta
                                topic={t}
                                used={used}
                                usedLabel="Used"
                                compact
                              />
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-0.5">
                            <button
                              type="button"
                              title="Like"
                              aria-label="Like"
                              className={`p-1 rounded border ${
                                t.feedback === "like"
                                  ? "border-emerald-400 bg-emerald-50"
                                  : "border-gray-200"
                              }`}
                              onClick={() =>
                                onFeedback(
                                  gen._id,
                                  t._id,
                                  t.feedback === "like" ? null : "like"
                                )
                              }
                            >
                              <ThumbsUp size={13} />
                            </button>
                            <button
                              type="button"
                              title="Dislike"
                              aria-label="Dislike"
                              className={`p-1 rounded border ${
                                t.feedback === "dislike"
                                  ? "border-rose-400 bg-rose-50"
                                  : "border-gray-200"
                              }`}
                              onClick={() =>
                                onFeedback(
                                  gen._id,
                                  t._id,
                                  t.feedback === "dislike" ? null : "dislike"
                                )
                              }
                            >
                              <ThumbsDown size={13} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 flex justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            className="px-2 py-1 rounded border border-gray-200 text-[11px] hover:border-purple-400"
                            onClick={() => onInsert(t.text)}
                          >
                            Insert
                          </button>
                          <button
                            type="button"
                            disabled={used}
                            className="px-2 py-1 rounded text-[11px] text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none"
                            onClick={() =>
                              onSendGenerated({
                                text: t.text,
                                topicGenerationId: String(gen._id),
                                topicItemId: String(t._id),
                                category: t.category || "",
                              })
                            }
                          >
                            Send
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}

        {!loading && hasMore && typeof onLoadMore === "function" && (
          <div className="pt-2 border-t border-gray-100 shrink-0">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:border-purple-400 hover:bg-gray-50 disabled:opacity-60 disabled:pointer-events-none"
            >
              {loadingMore ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Loader size={16} className="animate-spin text-purple-500" />
                  Loading…
                </span>
              ) : (
                "Load more"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import { displayTopicCategories } from "../lib/topicDisplay";

/**
 * Category + interest tag pills for a topic row (suggestions & history).
 * @param {{ topic: { category?: string, categories?: string[], interestTags?: string[] }, used?: boolean, usedLabel?: string, compact?: boolean }} props
 */
export default function TopicItemMeta({
  topic,
  used = false,
  usedLabel = "Used in chat",
  compact = false,
}) {
  const categories = displayTopicCategories(topic);
  const interestTags = Array.isArray(topic.interestTags)
    ? topic.interestTags
    : [];

  const catClass = compact
    ? "rounded-full bg-violet-50 text-violet-800 border border-violet-100 px-1.5 py-0.5 text-[10px]"
    : "rounded-full bg-violet-50 text-violet-800 border border-violet-100 px-2 py-0.5";
  const tagClass = compact
    ? "rounded-full bg-sky-50 text-sky-800 border border-sky-100 px-1.5 py-0.5 text-[10px]"
    : "rounded-full bg-sky-50 text-sky-800 border border-sky-100 px-2 py-0.5";
  const usedClass = compact
    ? "text-[10px] text-emerald-700 font-medium"
    : "text-emerald-700 font-medium";

  return (
    <div
      className={`flex flex-col gap-1 ${compact ? "" : "text-[11px] text-gray-500"}`}
    >
      {(categories.length > 0 || used) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((c) => (
            <span key={c} className={catClass}>
              {c.replaceAll("_", " ")}
            </span>
          ))}
          {used && <span className={usedClass}>{usedLabel}</span>}
        </div>
      )}
      {interestTags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {interestTags.map((tag) => (
            <span key={tag} className={tagClass}>
              {tag.replaceAll("_", " ")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

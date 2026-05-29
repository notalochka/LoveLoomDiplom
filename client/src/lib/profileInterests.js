export function getTopInterestTags(profileInterests, limit = 6) {
  const tagsByCategory = profileInterests?.tagsByCategory;
  if (!tagsByCategory || typeof tagsByCategory !== "object") return [];

  const tags = [];
  for (const value of Object.values(tagsByCategory)) {
    if (!Array.isArray(value)) continue;
    for (const tag of value) {
      if (typeof tag !== "string") continue;
      const normalized = tag.trim();
      if (!normalized) continue;
      tags.push(normalized);
      if (tags.length >= limit) return tags;
    }
  }
  return tags;
}


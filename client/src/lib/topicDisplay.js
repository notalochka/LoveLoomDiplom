export function displayTopicCategories(t) {
  if (Array.isArray(t.categories) && t.categories.length > 0)
    return t.categories;
  return t.category ? [t.category] : [];
}

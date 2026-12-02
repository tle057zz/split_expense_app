const KEY = "splitflow.book.v1";

export function emptyBook() {
  return { groups: [], activeGroupId: null, viewHidden: false };
}

export function normalizeBook(data) {
  if (!data || typeof data !== "object") return emptyBook();
  if (Array.isArray(data.groups)) {
    const groups = data.groups
      .filter((group) => group && group.id && group.name)
      .map((group) => ({
        id: group.id,
        name: group.name,
        members: Array.isArray(group.members) ? group.members : [],
        expenses: Array.isArray(group.expenses) ? group.expenses : [],
      }));
    const activeGroupId = groups.some((group) => group.id === data.activeGroupId)
      ? data.activeGroupId
      : (groups[0]?.id ?? null);
    return { groups, activeGroupId, viewHidden: Boolean(data.viewHidden) };
  }
  if (data.group?.id && data.group?.name) {
    return {
      groups: [
        {
          id: data.group.id,
          name: data.group.name,
          members: Array.isArray(data.group.members) ? data.group.members : [],
          expenses: Array.isArray(data.expenses) ? data.expenses : [],
        },
      ],
      activeGroupId: data.group.id,
      viewHidden: false,
    };
  }
  return emptyBook();
}

export function loadBook(storage = localStorage) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return emptyBook();
    return normalizeBook(JSON.parse(raw));
  } catch {
    return emptyBook();
  }
}

export function saveBook(book, storage = localStorage) {
  storage.setItem(KEY, JSON.stringify(book));
}

export function createGroup(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) throw new Error("Enter a group name");
  return { id: crypto.randomUUID(), name: trimmed, members: [], expenses: [] };
}

export function addGroup(book, name) {
  const group = createGroup(name);
  const duplicate = book.groups.some(
    (item) => item.name.toLowerCase() === group.name.toLowerCase(),
  );
  if (duplicate) throw new Error("That group already exists");
  return {
    ...book,
    groups: [...book.groups, group],
    activeGroupId: group.id,
    viewHidden: false,
  };
}

export function showGroup(book, groupId) {
  if (!book.groups.some((group) => group.id === groupId)) {
    throw new Error("Choose a group");
  }
  return { ...book, activeGroupId: groupId, viewHidden: false };
}

export function hideGroupView(book) {
  return { ...book, viewHidden: true };
}

export function renameGroup(group, name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) throw new Error("Enter a group name");
  return { ...group, name: trimmed };
}

export function addMember(group, name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) throw new Error("Enter a name");
  const duplicate = group.members.some(
    (member) => member.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (duplicate) throw new Error("That name is already in the group");
  return {
    ...group,
    members: [...group.members, { id: crypto.randomUUID(), name: trimmed }],
  };
}

export function removeMember(group, memberId) {
  return {
    ...group,
    members: group.members.filter((member) => member.id !== memberId),
  };
}

// A personal task or event belongs to the person who created it. Everyone else's
// calendar leaves it out; admins see everything.
export function visibleToUser(record, user) {
  if (!record?.is_personal) return true;
  if (user?.role === "admin") return true;
  if (!user) return false;
  return record.owner_email === user.email || record.created_by_id === user.id;
}

// The fields a personal item carries, or nothing for a shop-wide one.
export function personalFields(user, isAdmin) {
  if (isAdmin || !user) return {};
  return { is_personal: true, owner_email: user.email };
}
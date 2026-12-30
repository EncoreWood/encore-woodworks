// One person is the owner, everyone else is staff. Shared by the assistant's
// read functions so the rule can never drift between them.
const OWNER_EMAIL = "ben@encorewood.com";
const OWNER_NAME = "ben ivie";

export const isOwner = (user) => {
  const email = (user?.email || "").trim().toLowerCase();
  const name = (user?.full_name || user?.name || "").trim().toLowerCase();
  return email === OWNER_EMAIL || (name === OWNER_NAME && user?.role === "admin");
};
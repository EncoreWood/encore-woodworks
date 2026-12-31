const KEY = "encore.navBackStack";
const MAX = 30;

const read = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};

// Every page the phone has shown, so Back can step through them even where the
// native app shell swallows browser history.
export const recordVisit = (path) => {
  const stack = read();
  if (stack[stack.length - 1] === path) return;
  stack.push(path);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-MAX)));
  } catch {}
};

// The page to step back to, or null when there is nothing behind this one.
export const backTarget = (currentPath) => {
  const stack = read();
  while (stack.length && stack[stack.length - 1] === currentPath) stack.pop();
  return stack[stack.length - 1] || null;
};
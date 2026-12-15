import { createContext, useContext } from "react";

export const TabsContext = createContext(null);

// The tab a page is rendered inside: its own id and whether it is the one in
// front. A page kept open behind another tab must not act on the front tab.
export const TabIdentityContext = createContext({ id: null, active: true });

export const useCurrentTab = () => useContext(TabIdentityContext);

export function useTabs() {
  const context = useContext(TabsContext);
  if (!context) throw new Error("useTabs must be used inside TabShell");
  return context;
}
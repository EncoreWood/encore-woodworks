import { QueryClient } from '@tanstack/react-query';


export const queryClientInstance = new QueryClient({
	defaultOptions: {
		queries: {
			// No global polling. Every open tab stays mounted in the app, so a
			// background interval ran once per query per open tab and pushed the
			// app over the entity rate limit. Screens that need to stay live set
			// their own refetchInterval, and realtime subscriptions keep the rest
			// current.
			refetchInterval: false,
			refetchIntervalInBackground: false,
			refetchOnWindowFocus: true,           // re-sync when the user comes back to the app
			staleTime: 15_000,                    // consider data fresh for 15s to avoid redundant fetches
			retry: 1,
			// A failed call (a rate limit, a blip) waits before trying once more,
			// instead of hammering straight away.
			retryDelay: 2000,
		},
	},
});
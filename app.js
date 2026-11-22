// True inside the JARIN mobile app (Capacitor). The app bundles these pages, so links back to the
// web (email sign-in links, the chat API) must use the real web addresses.
export const isApp = !!(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const WEB_ORIGIN = 'https://jarin-website.vercel.app';
export const DASH_ORIGIN = 'https://jarin-dashboard.vercel.app';

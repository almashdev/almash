// REQ-120: a tap on a phone alert opens the alert's page (the site sends it in data.url, push/fcm.ts). On an iPhone the tap
// comes through expo-notifications, on Android through Firebase, and some phones report one tap through both: the page opens
// once. The two packages come in as arguments, so an app without them still builds and Node tests this file.
type Data = Record<string, unknown> | null | undefined;
export interface TapResponse { notification: { request: { content: { data?: Data }; trigger?: unknown } } }
/** `import * as Notifications from 'expo-notifications'` */
export interface TapNotifications {
  getLastNotificationResponse(): TapResponse | null; clearLastNotificationResponse(): void;
  addNotificationResponseReceivedListener(l: (r: TapResponse) => void): { remove(): void };
}
/** getInitialNotification and onNotificationOpenedApp of '@react-native-firebase/messaging', with the app's messaging already in them. */
export interface TapFirebase { initial(): Promise<{ data?: Data } | null>; opened(l: (m: { data?: Data }) => void): () => void }

/** The page of an alert: a path of the site, or null. */
export function alertPath(data: Data): string | null {
  const u = data?.url;
  return typeof u === 'string' && u.length <= 500 && /^\/(?![\/\\])/.test(u) ? u : null;
}
const pathOf = (r: TapResponse): string | null =>
  // an iPhone keeps what the site sent beside the alert's own words, and shows it here or there by how the alert was sent
  alertPath(r.notification.request.content.data) ?? alertPath((r.notification.request.trigger as { payload?: Data } | null | undefined)?.payload);

/** Two reports of the same page this close together are one tap. */
export const SAME_TAP_MS = 3_000;
/** Call it once the app can open a page. The tap that started the app is followed first. Returns the function that stops it. */
export function watchAlertTaps(n: TapNotifications | null, f: TapFirebase | null, open: (path: string) => void, now: () => number = Date.now): () => void {
  let last = '', at = -Infinity, on = true;
  const go = (path: string | null) => {
    if (!path || !on || (path === last && now() - at < SAME_TAP_MS)) return;
    last = path; at = now(); open(path);
  };
  const stops: Array<() => void> = [];
  if (n) {
    try {
      const r = n.getLastNotificationResponse();
      if (r) { n.clearLastNotificationResponse(); go(pathOf(r)); }
      const s = n.addNotificationResponseReceivedListener((x) => { try { n.clearLastNotificationResponse(); } catch { /* nothing kept */ } go(pathOf(x)); });
      stops.push(() => s.remove());
    } catch { /* a phone without alerts */ }
  }
  if (f) {
    try {
      f.initial().then((m) => go(alertPath(m?.data)), () => undefined);
      stops.push(f.opened((m) => go(alertPath(m.data))));
    } catch { /* a build without the Firebase files */ }
  }
  return () => { on = false; stops.forEach((s) => s()); };
}

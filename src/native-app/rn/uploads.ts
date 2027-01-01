import { AppState, Platform } from 'react-native';
import { Outbox, Refused, type Options, type Result, type Sender, type Source, type Words, WORDS } from '../../uploads/core';
import { readAnswer } from '../../uploads/answer';
import { fromAssets, phoneStore } from '../uploads-logic';

// Photos sent behind the person in the app. The queue lives outside every screen, so moving about never stops it, and in the
// app's own folder, so closing the app never loses it. On an iPhone each file is handed to the system's own background
// transfer, which goes on while the app is in the background; on Android sending goes on while the system keeps the app
// alive, and carries on by itself at the next open. No new package: expo-image-picker and expo-file-system are in every
// brand app that takes photos.
type Legacy = typeof import('expo-file-system/legacy');
type Pick = typeof import('expo-image-picker');
const files = (): Legacy | null => { try { return require('expo-file-system/legacy') as Legacy; } catch { return null; } };
const picker = (): Pick | null => { try { return require('expo-image-picker') as Pick; } catch { return null; } };
const need = 'This app build cannot use photos yet. Update the app.';

export type AppUploads = Outbox & {
  /** Many photos from the library, or one from the camera. Answers a problem in plain words, or null. */
  pick(from: 'library' | 'camera', o: PickOptions): Promise<string | null>;
};
export type PickOptions = {
  group: string; sender: string; args?: Record<string, string>; max?: number; already?: number; maxMb?: number;
  /** false for an identity document: the app keeps no copy */
  keep?: boolean; alone?: boolean; front?: boolean;
};

/** The brand's one queue. Call it once, outside every component, and give UploadTray the signed-in account's id. */
export function createAppUploads(o: Options): AppUploads {
  const fs = files();
  const store = fs ? phoneStore(fs) : null;
  const box = new Outbox(o, { store: store ?? { claim: async () => [], put: async () => { throw new Error('no files'); }, del: async () => {}, wipe: async () => {} },
    release: (file) => { if (file.uri) void fs?.deleteAsync(file.uri, { idempotent: true }).catch(() => undefined); } }) as AppUploads;
  box.pick = async (from, p) => {
    const ip = picker();
    if (!ip || !fs || !store) return need;
    const max = p.max ?? 40;
    const room = max - (p.already ?? 0) - box.group(p.group).length;
    if (room <= 0) return box.words.over(1, max);
    if (from === 'camera' && !(await ip.requestCameraPermissionsAsync()).granted) return 'Allow the camera in your phone settings, or choose photos from the library.';
    // the library needs no permission: the phone's own picker shows it, and the app sees only what was picked
    const base = { mediaTypes: ['images' as const], quality: 0.8, exif: false };
    const r = await (from === 'camera' ? ip.launchCameraAsync({ ...base, ...(p.front ? { cameraType: ip.CameraType.front } : {}) })
      : ip.launchImageLibraryAsync({ ...base, allowsMultipleSelection: room > 1, selectionLimit: room, orderedSelection: true, preferredAssetRepresentationMode: ip.UIImagePickerPreferredAssetRepresentationMode.Compatible })).catch(() => null);
    if (!r) return box.words.unreadable;
    if (r.canceled || !r.assets) return null;
    const owner = box.user;
    let out = false;
    for (const a of fromAssets(r.assets).slice(0, room)) {
      let file: Source = a;
      if (p.keep !== false) {
        // a full phone: it still goes out from the picker's copy
        try { file = await store.keep(a); void fs.deleteAsync(a.uri!, { idempotent: true }).catch(() => undefined); } catch { file = a; }
      }
      // signed out, or someone else signed in, while the picker was open
      if (owner === null || box.user !== owner || box.add({ group: p.group, file, name: a.name, sender: p.sender, args: p.args, keep: p.keep, alone: p.alone, shrink: false,
        limit: { bytes: (p.maxMb ?? 25) * 1024 * 1024 } }) === null) { out = true; void fs.deleteAsync(file.uri!, { idempotent: true }).catch(() => undefined); }
    }
    if (out) return box.words.signIn;
    return r.assets.length > room ? box.words.over(r.assets.length - room, max) : null;
  };
  AppState.addEventListener('change', (s) => {
    // an iPhone stops this code soon after the app is left, but not transfers already handed over: hand them all over now
    box.parallel = s === 'active' || Platform.OS !== 'ios' ? 3 : 60;
    if (s === 'active') box.wake(); else box.run();
  });
  setInterval(() => box.run(), 2_000);
  return box;
}

export type AppSenderConfig = {
  url: string | ((args: Record<string, string>) => string);
  getToken: () => Promise<string | null>;
  headers?: () => Record<string, string>;
  field?: string; /** the bytes alone as the body, for a route that reads its args from the address */ raw?: boolean; read?: (r: Result) => Result; words?: Partial<Words>;
};
/** A sender for one route of the brand's app API: multipart with the same bearer token as every other call, and the key. */
export function appSender(cfg: AppSenderConfig): Sender {
  const words = { ...WORDS, ...cfg.words };
  return async (job, { key, signal, progress }) => {
    const fs = files();
    if (!fs) throw new Refused(need);
    const info = await fs.getInfoAsync(job.file.uri!).catch(() => null);
    if (!info?.exists) throw new Refused(words.gone);
    if (job.limit.bytes && 'size' in info && info.size > job.limit.bytes) throw new Refused(words.big(Math.floor(job.limit.bytes / 1024 / 1024)));
    const token = await cfg.getToken();
    if (signal.aborted) throw new Error('stopped');
    const headers: Record<string, string> = { accept: 'application/json', 'idempotency-key': key, ...cfg.headers?.() };
    if (token) headers.authorization = `Bearer ${token}`;
    const task = fs.createUploadTask(typeof cfg.url === 'string' ? cfg.url : cfg.url(job.args), job.file.uri!, {
      httpMethod: 'POST', sessionType: fs.FileSystemSessionType.BACKGROUND, headers: cfg.raw ? { ...headers, 'content-type': 'application/octet-stream' } : headers,
      ...(cfg.raw ? { uploadType: fs.FileSystemUploadType.BINARY_CONTENT } : { uploadType: fs.FileSystemUploadType.MULTIPART, fieldName: cfg.field ?? 'file', mimeType: job.type, parameters: job.args })
    }, (p) => { if (p.totalBytesExpectedToSend > 0) progress(p.totalBytesSent / p.totalBytesExpectedToSend); });
    const stop = () => { void task.cancelAsync().catch(() => undefined); };
    signal.addEventListener('abort', stop);
    try {
      const r = await task.uploadAsync();
      if (!r) throw new Error('stopped');
      const got = readAnswer(r.status, r.body, words);
      return cfg.read ? cfg.read(got) : got;
    } finally { signal.removeEventListener('abort', stop); }
  };
}

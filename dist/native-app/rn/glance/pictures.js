import { Platform } from 'react-native';
import { widgetsDirectory } from 'expo-widgets';
import { fitPics, PIC_MAX } from "../../../glance/model.js";
import { isPicture, picFile } from "../../glance-sync.js";
// REQ-120: the pictures a widget shows, ready before it draws (a widget reads nothing from the web). Each address is read once,
// with no sign-in, and kept as a file. iPhone: the picture itself goes along with the board (the widget shares no folder with
// the app). Android: the file, in the widgets' own folder. One that cannot be read is left out: the row shows its icon.
const fsys = () => { try {
    return require('expo-file-system');
}
catch {
    return null;
} };
/** One slow picture is left out this time and does not take the others with it. */
const EACH_MS = 5_000;
let wanted = new Set();
const reading = new Map();
/** `pictures` of createGlance. `site`: the brand's own website, https://brand.example */
export const widgetPictures = (site) => async (paths) => {
    const fs = fsys();
    if (!fs)
        return {};
    const android = Platform.OS === 'android';
    const dir = android && widgetsDirectory ? new fs.Directory(widgetsDirectory) : new fs.Directory(fs.Paths.cache, 'glance');
    if (!dir.exists)
        dir.create({ intermediates: true, idempotent: true });
    wanted = new Set(paths.map(picFile));
    // the ones no longer shown go, all of them when someone signs out
    for (const f of dir.list())
        if (f instanceof fs.File && f.name.startsWith('glance-') && !wanted.has(f.name))
            f.delete();
    /** The picture as text, or null. A file only gets its name once it is whole and a picture. */
    const read = async (path) => {
        const name = picFile(path), kept = new fs.File(dir, name);
        const part = kept.exists ? null : new fs.File(fs.Paths.cache, `${name}-${Date.now()}.part`);
        const from = part ?? kept;
        try {
            if (part)
                await fs.File.downloadFileAsync(new URL(path, site).toString(), part);
            // an original, not a small one, is never read into memory
            const text = from.size && from.size <= PIC_MAX ? await from.base64() : '';
            if (!isPicture(text)) {
                from.delete();
                return null;
            }
            if (part) {
                // signed out, or another board, while it was on its way
                if (!wanted.has(name)) {
                    part.delete();
                    return null;
                }
                await part.move(kept);
            }
            return `data:image/jpeg;base64,${text}`;
        }
        catch {
            try {
                if (part?.exists)
                    part.delete();
            }
            catch { /* the phone empties this folder itself */ }
            return null;
        }
    };
    const got = await Promise.all(paths.map(async (path) => {
        let p = reading.get(path);
        if (!p) {
            p = read(path).finally(() => reading.delete(path));
            reading.set(path, p);
        }
        let t;
        const text = await Promise.race([p, new Promise((r) => { t = setTimeout(() => r(null), EACH_MS); })]);
        clearTimeout(t);
        return text ? [path, text] : null;
    }));
    // the length of the text is what the limit counts, on both phones
    const fits = fitPics(got.filter((x) => x !== null));
    return android ? Object.fromEntries(Object.keys(fits).map((p) => [p, new fs.File(dir, picFile(p)).uri])) : fits;
};

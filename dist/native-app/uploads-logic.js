const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
export function phoneStore(fs, folder = 'uploads') {
    const dir = `${fs.documentDirectory ?? ''}${folder}/`;
    const made = new Set(); // copied since the app opened, perhaps not in an entry yet
    const files = new Map(); // entry id to its file in the folder
    let n = 0, swept = false;
    const ready = () => fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
    const rm = (name) => fs.deleteAsync(dir + name, { idempotent: true }).catch(() => undefined);
    const inside = (uri) => (uri?.startsWith(dir) ? uri.slice(dir.length) : null);
    async function rows() {
        const names = (await fs.readDirectoryAsync(dir).catch(() => [])).filter((x) => x.endsWith('.json'));
        return Promise.all(names.map(async (name) => {
            // half written when the app was closed: dropped
            try {
                return { name, e: JSON.parse(await fs.readAsStringAsync(dir + name)) };
            }
            catch {
                return { name, e: null };
            }
        }));
    }
    return {
        /** Copies a picked file into the app's folder. */
        async keep(file) {
            await ready();
            const name = `f${Date.now().toString(36)}-${(n++).toString(36)}-${Math.random().toString(36).slice(2, 8)}.${EXT[file.type] ?? 'bin'}`;
            made.add(name);
            await fs.copyAsync({ from: file.uri, to: dir + name });
            return { ...file, uri: dir + name };
        },
        async claim(owner, oldest) {
            await ready();
            const out = [];
            for (const { name, e } of await rows()) {
                if (!e || e.born < oldest || (owner !== null && e.owner !== owner)) {
                    await rm(name);
                    if (e?.t === 'job' && e.file?.uri)
                        await rm(e.file.uri);
                    continue;
                }
                // only the file's name is kept: the folder's full path changes with every app update
                if (e.t === 'job' && e.file?.uri) {
                    files.set(e.id, e.file.uri);
                    e.file = { ...e.file, uri: dir + e.file.uri };
                }
                if (owner !== null)
                    out.push(e);
            }
            if (!swept) {
                swept = true;
                const used = new Set(files.values());
                for (const x of await fs.readDirectoryAsync(dir).catch(() => []))
                    if (!x.endsWith('.json') && !used.has(x) && !made.has(x))
                        await rm(x);
            }
            return out;
        },
        async put(e) {
            await ready();
            const had = files.get(e.id);
            const name = e.t === 'job' ? inside(e.file?.uri) : null;
            if (name)
                files.set(e.id, name);
            await fs.writeAsStringAsync(`${dir}${e.id}.json`, JSON.stringify(e.t === 'job' && e.file ? { ...e, file: { ...e.file, uri: name ?? undefined } } : e));
            if (had && !name) {
                files.delete(e.id);
                await rm(had);
            } // it has arrived: the copy goes
        },
        async del(ids) {
            for (const id of ids) {
                await rm(`${id}.json`);
                const f = files.get(id);
                if (f) {
                    files.delete(id);
                    await rm(f);
                }
            }
        },
        async wipe() { files.clear(); made.clear(); await fs.deleteAsync(dir, { idempotent: true }).catch(() => undefined); }
    };
}
/** What a picker answered, as files for the queue. */
export function fromAssets(assets) {
    return assets.map((a) => {
        const ext = /\.([a-z0-9]+)$/i.exec(a.fileName ?? a.uri)?.[1]?.toLowerCase();
        const type = a.mimeType || Object.entries(EXT).find(([, x]) => x === (ext === 'jpeg' ? 'jpg' : ext))?.[0] || 'image/jpeg';
        // some phones give no size: the server checks it
        return { uri: a.uri, name: a.fileName ?? '', type, size: a.fileSize || 1 };
    });
}

import { readdir, stat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Imports every matching file under `paths`. The default export can be:
// - a method definition `{ model, ... }` → exposer.use(definition)
// - a function `exposer => { ... }` → called with the instance
// Errors are not swallowed: a broken file makes build() fail with the file path.
export default async (exposer, { paths, getFile } = {}) => {
    if (!paths) throw new Error('ExposerJS: add `paths` in the autoImport config');
    getFile ??= name => name.includes('.js');
    if (!Array.isArray(paths)) paths = [paths];

    for (const path of paths)
        await checkAndImport(exposer, path, getFile);
};

async function checkAndImport(exposer, path, getFile) {
    for (const dirent of await readdir(path)) {
        const newPath = join(path, dirent);
        if ((await stat(newPath)).isDirectory()) {
            await checkAndImport(exposer, newPath, getFile);
            continue;
        }
        if (!getFile(dirent)) continue;

        try {
            const { default: exported } = await import(pathToFileURL(await realpath(newPath)).href);
            if (typeof exported == 'function') await exported(exposer);
            else if (exported && typeof exported == 'object') exposer.use(exported);
        } catch (err) {
            throw new Error(`ExposerJS: autoImport failed in ${newPath}: ${err.message}`, { cause: err });
        }
    }
}

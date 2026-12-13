import { readdir, stat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Imports every matching file under `paths`. The default export can be:
// - a method definition `{ model, ... }` → exposer.use(definition)
// - a function `exposer => { ... }` → called with the instance
export default async (exposer, { paths, getFile } = {}) => {
    if (!paths) return console.log('CRITICAL ERROR: add `paths` in autoImport config');
    getFile ??= name => name.includes('.js');
    if (!Array.isArray(paths)) paths = [paths];

    for (const path of paths)
        await checkAndImport(exposer, path, getFile);
};

async function checkAndImport(exposer, path, getFile) {
    try {
        for (const dirent of await readdir(path)) {
            const newPath = join(path, dirent);
            if ((await stat(newPath)).isDirectory()) {
                await checkAndImport(exposer, newPath, getFile);
                continue;
            }
            if (!getFile(dirent)) continue;

            const { default: exported } = await import(pathToFileURL(await realpath(newPath)).href);
            if (typeof exported == 'function') await exported(exposer);
            else if (exported && typeof exported == 'object') exposer.use(exported);
        }
    } catch (err) {
        console.log(err);
    }
}

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const DEFAULTS_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../config.yml');
const USER_FILES = ['exposerjs/config.yml', 'exposerjs/config.yaml'];
export const DEFAULT_TOKEN_KEY = 'EXPOSER_TOKEN_KEY';

// Config precedence: defaults (core config.yml) < exposerjs/config.yml < inline config.
export default function loadConfig(inlineConfig = {}, { cwd = process.cwd() } = {}) {
    const defaults = readYaml(DEFAULTS_PATH);
    const userFile = USER_FILES.map(file => join(cwd, file)).find(existsSync);
    const fileConfig = userFile ? readYaml(userFile) : {};

    const config = deepMerge(deepMerge(defaults, fileConfig), inlineConfig);

    if (config.tokenVerify && config.tokenKey === DEFAULT_TOKEN_KEY)
        console.warn('ExposerJS: tokenKey is the default value. Set your own secret with `tokenKey`.');

    return config;
}

// Plain objects are merged, arrays and other values are replaced,
// `null` removes the key and `undefined` keeps the base value.
export function deepMerge(base, override) {
    const result = { ...base };
    for (const key in override) {
        const value = override[key];
        if (value === undefined) continue;
        if (value === null) delete result[key];
        else if (isPlainObject(value) && isPlainObject(result[key])) result[key] = deepMerge(result[key], value);
        else result[key] = value;
    }
    return result;
}

function isPlainObject(value) {
    return Object.prototype.toString.call(value) === '[object Object]';
}

function readYaml(path) {
    return yaml.load(readFileSync(path, 'utf8')) ?? {};
}

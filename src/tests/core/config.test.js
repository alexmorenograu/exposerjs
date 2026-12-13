import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import loadConfig, { deepMerge, DEFAULT_TOKEN_KEY } from '../../core/config.js';
import { silenceConsole } from '../helpers/fakes.js';

describe('core/config', () => {
    let dir;
    const load = (inline, cwd = dir) => loadConfig({ tokenKey: 'secret', ...inline }, { cwd });
    const writeUserConfig = (content, file = 'config.yml') => {
        mkdirSync(join(dir, 'exposerjs'), { recursive: true });
        writeFileSync(join(dir, 'exposerjs', file), content);
    };

    before(() => {
        silenceConsole();
        dir = mkdtempSync(join(tmpdir(), 'exposer-config-'));
    });
    beforeEach(() => rmSync(join(dir, 'exposerjs'), { recursive: true, force: true }));
    after(() => rmSync(dir, { recursive: true, force: true }));

    describe('loadConfig()', () => {
        it('loads defaults from the core config.yml', () => {
            const config = load();
            assert.equal(config.prefix, '/api');
            assert.equal(config.verbs.get.findUnique, '/:id');
        });

        it('exposerjs/config.yml overrides defaults', () => {
            writeUserConfig('port: 4000\n');
            const config = load();
            assert.equal(config.port, 4000);
            assert.equal(config.prefix, '/api');
        });

        it('also finds exposerjs/config.yaml', () => {
            writeUserConfig('port: 4001\n', 'config.yaml');
            assert.equal(load().port, 4001);
        });

        it('an empty exposerjs/config.yml keeps defaults', () => {
            writeUserConfig('');
            assert.equal(load().prefix, '/api');
        });

        it('inline config overrides the yml file', () => {
            writeUserConfig('port: 4000\nprefix: /yml\n');
            const config = load({ prefix: '/v1' });
            assert.equal(config.prefix, '/v1');
            assert.equal(config.port, 4000);
        });

        it('nested user options keep the other default keys', () => {
            const config = load({ aclModel: { model: 'x' } });
            assert.equal(config.aclModel.model, 'x');
            assert.equal(config.aclModel.tableName, 'acls');
        });

        it('null removes a default key (e.g. a verb)', () => {
            const config = load({ verbs: { get: { count: null } } });
            assert.equal('count' in config.verbs.get, false);
            assert.equal(config.verbs.get.findMany, '');
        });

        it('returns a new object every time (no global)', () => {
            const a = load({ port: 1 });
            const b = load();
            assert.notEqual(a.verbs, b.verbs);
            assert.equal(b.port, 3001);
            assert.equal(global.CONFIG, undefined);
        });

        it('warns when tokenVerify is on and tokenKey is the default', () => {
            console.warn.mock.resetCalls();
            loadConfig({}, { cwd: dir });
            assert.equal(console.warn.mock.callCount(), 1);
            assert.match(console.warn.mock.calls[0].arguments[0], /tokenKey/);
        });

        it('does not warn with a custom tokenKey or tokenVerify off', () => {
            console.warn.mock.resetCalls();
            load();
            loadConfig({ tokenVerify: false, tokenKey: DEFAULT_TOKEN_KEY }, { cwd: dir });
            assert.equal(console.warn.mock.callCount(), 0);
        });
    });

    describe('deepMerge()', () => {
        it('merges plain objects recursively', () => {
            assert.deepEqual(deepMerge({ a: { b: 1, c: 2 } }, { a: { c: 3 } }), { a: { b: 1, c: 3 } });
        });

        it('replaces arrays', () => {
            assert.deepEqual(deepMerge({ a: [1, 2] }, { a: [3] }), { a: [3] });
        });

        it('replaces an object with a non-object value', () => {
            const fn = () => {};
            assert.deepEqual(deepMerge({ a: { b: 1 } }, { a: fn }), { a: fn });
        });

        it('null removes the key, undefined keeps the base value', () => {
            assert.deepEqual(deepMerge({ a: 1, b: 2 }, { a: null, b: undefined }), { b: 2 });
        });

        it('does not mutate its inputs', () => {
            const base = { a: { b: 1 } };
            deepMerge(base, { a: { b: 2 } });
            assert.deepEqual(base, { a: { b: 1 } });
        });
    });
});

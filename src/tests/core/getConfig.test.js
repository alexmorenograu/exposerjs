import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import setConfig from '../../core/getConfig.js';
import { silenceConsole } from '../helpers/fakes.js';

describe('core/getConfig', () => {
    const originalCwd = process.cwd();
    let dir;

    before(() => {
        silenceConsole();
        dir = mkdtempSync(join(tmpdir(), 'exposer-config-'));
        process.chdir(dir);
    });
    after(() => {
        process.chdir(originalCwd);
        rmSync(dir, { recursive: true, force: true });
    });

    it('loads defaults from config.yml', () => {
        setConfig();
        assert.equal(global.CONFIG.prefix, '/api');
        assert.equal(global.CONFIG.verbs.get.findUnique, '/:id');
    });

    it('user exposerjs/config.yml overrides defaults', () => {
        mkdirSync(join(dir, 'exposerjs'), { recursive: true });
        writeFileSync(join(dir, 'exposerjs/config.yml'), 'port: 4000\n');
        setConfig();
        assert.equal(global.CONFIG.port, 4000);
        assert.equal(global.CONFIG.prefix, '/api');
        rmSync(join(dir, 'exposerjs'), { recursive: true });
    });

    it('run({ config }) overrides yml and warns as deprecated', () => {
        setConfig({ prefix: '/v1' });
        assert.equal(global.CONFIG.prefix, '/v1');
        assert.equal(console.warn.mock.callCount() > 0, true);
    });

    it('nested user options keep the other default keys', { todo: 'BUG: shallow merge, aclModel: { model: "x" } drops tableName, name, allow' }, () => {
        setConfig({ aclModel: { model: 'x' } });
        assert.equal(global.CONFIG.aclModel.tableName, 'acls');
    });
});

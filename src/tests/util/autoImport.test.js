import { describe, it, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import autoImport from '../../util/autoImport.js';
import { silenceConsole } from '../helpers/fakes.js';

describe('util/autoImport', () => {
    let dir;
    const createInstance = () => ({ use: mock.fn(), touched: [] });

    before(() => {
        silenceConsole();
        dir = mkdtempSync(join(tmpdir(), 'exposer-autoimport-'));
        mkdirSync(join(dir, 'nested'));
        writeFileSync(join(dir, 'definition.js'), 'export default { model: "post", hello: () => "hi" };');
        writeFileSync(join(dir, 'nested/setup.js'), 'export default exposer => { exposer.touched.push("setup"); };');
        writeFileSync(join(dir, 'noDefault.js'), 'export const x = 1;');
        writeFileSync(join(dir, 'notes.txt'), 'ignored');
    });
    after(() => rmSync(dir, { recursive: true, force: true }));

    it('registers an exported definition with exposer.use', async () => {
        const exposer = createInstance();
        await autoImport(exposer, { paths: dir });
        assert.equal(exposer.use.mock.callCount(), 1);
        assert.equal(exposer.use.mock.calls[0].arguments[0].model, 'post');
    });

    it('calls an exported function with the instance (also in subfolders)', async () => {
        const exposer = createInstance();
        await autoImport(exposer, { paths: [dir] });
        assert.deepEqual(exposer.touched, ['setup']);
    });

    it('uses getFile to choose the files', async () => {
        const exposer = createInstance();
        await autoImport(exposer, { paths: dir, getFile: name => name == 'setup.js' });
        assert.equal(exposer.use.mock.callCount(), 0);
        assert.deepEqual(exposer.touched, ['setup']);
    });

    it('logs and does nothing without paths', async () => {
        const exposer = createInstance();
        await autoImport(exposer, {});
        assert.equal(exposer.use.mock.callCount(), 0);
    });
});

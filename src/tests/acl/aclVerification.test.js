import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import createAcl from '../../acl/aclVerification.js';

describe('acl/aclVerification', () => {
    let acl;
    const rolesOf = (model, name) => [...acl.snapshot().get(model).get(name)];

    beforeEach(() => {
        acl = createAcl({ aclVerify: true });
    });

    describe('addAcls()', () => {
        it('accepts an object', () => {
            acl.addAcls({ model: 'user', name: 'findMany', role: 'admin' });
            assert.deepEqual(rolesOf('user', 'findMany'), ['admin']);
        });

        it('accepts an array [model, name, role]', () => {
            acl.addAcls(['user', 'findMany', 'admin']);
            assert.deepEqual(rolesOf('user', 'findMany'), ['admin']);
        });

        it('accepts a list of objects', () => {
            acl.addAcls([{ model: 'user', name: 'findMany', role: 'a' }, { model: 'user', name: 'findMany', role: 'b' }]);
            assert.deepEqual(rolesOf('user', 'findMany'), ['a', 'b']);
        });

        it('ignores non-object values', () => {
            acl.addAcls('nope');
            acl.addAcls(null);
            assert.equal(acl.snapshot().size, 0);
        });
    });

    describe('addModel()', () => {
        it('adds several methods with one or many roles', () => {
            acl.addModel('post', [['findMany', '$'], ['create', ['admin', 'editor']]]);
            assert.deepEqual(rolesOf('post', 'findMany'), ['$']);
            assert.deepEqual(rolesOf('post', 'create'), ['admin', 'editor']);
        });

        it('does not mutate the given list', () => {
            const acls = [['findMany', '$']];
            acl.addModel('post', acls);
            assert.deepEqual(acls, [['findMany', '$']]);
        });
    });

    describe('check()', () => {
        it('allows everything when aclVerify is false', () => {
            acl = createAcl({ aclVerify: false });
            assert.doesNotThrow(() => acl.check('user', 'findMany'));
        });

        it('denies when the model has no ACL', () => {
            assert.throws(() => acl.check('user', 'findMany', 'admin'), { statusCode: 401 });
        });

        it('denies when the method has no ACL', () => {
            acl.addAcls(['user', 'create', 'admin']);
            assert.throws(() => acl.check('user', 'findMany', 'admin'), { statusCode: 401 });
        });

        it('"$" allows anonymous users', () => {
            acl.addAcls(['user', 'findMany', '$']);
            assert.doesNotThrow(() => acl.check('user', 'findMany', undefined));
        });

        it('"*" allows any logged role but not anonymous', () => {
            acl.addAcls(['user', 'findMany', '*']);
            assert.doesNotThrow(() => acl.check('user', 'findMany', 'guest'));
            assert.throws(() => acl.check('user', 'findMany', undefined), { statusCode: 401 });
        });

        it('allows only listed roles', () => {
            acl.addAcls(['user', 'findMany', 'admin']);
            assert.doesNotThrow(() => acl.check('user', 'findMany', 'admin'));
            assert.throws(() => acl.check('user', 'findMany', 'guest'), { statusCode: 401 });
        });
    });

    describe('clear(), snapshot() and restore()', () => {
        it('clear() removes every ACL', () => {
            acl.addAcls(['user', 'findMany', '$']);
            acl.clear();
            assert.equal(acl.snapshot().size, 0);
        });

        it('snapshot() is a copy: later changes do not affect it', () => {
            acl.addAcls(['user', 'findMany', 'admin']);
            const snapshot = acl.snapshot();
            acl.addAcls(['user', 'findMany', 'guest']);
            assert.deepEqual([...snapshot.get('user').get('findMany')], ['admin']);
        });

        it('restore() replaces the list and removes ACLs added later', () => {
            acl.addAcls(['user', 'findMany', 'admin']);
            const snapshot = acl.snapshot();
            acl.addAcls(['user', 'findMany', 'guest']);
            acl.restore(snapshot);
            assert.throws(() => acl.check('user', 'findMany', 'guest'), { statusCode: 401 });
            assert.doesNotThrow(() => acl.check('user', 'findMany', 'admin'));
        });

        it('restore() without snapshot leaves an empty list', () => {
            acl.addAcls(['user', 'findMany', 'admin']);
            acl.restore(undefined);
            assert.equal(acl.snapshot().size, 0);
        });

        it('two instances do not share ACLs', () => {
            const other = createAcl({ aclVerify: true });
            acl.addAcls(['user', 'findMany', '$']);
            assert.throws(() => other.check('user', 'findMany'), { statusCode: 401 });
        });
    });
});

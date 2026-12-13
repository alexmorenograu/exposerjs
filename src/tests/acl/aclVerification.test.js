import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { addAcls, addModel, aclCheck, getAclList, dropAcls } from '../../acl/aclVerification.js';
import { loadConfig } from '../helpers/fakes.js';

const rolesOf = (model, name) => [...getAclList().get(model).get(name)];

describe('acl/aclVerification', () => {
    beforeEach(() => {
        loadConfig();
        dropAcls();
    });

    describe('addAcls()', () => {
        it('accepts an object', () => {
            addAcls({ model: 'user', name: 'findMany', role: 'admin' });
            assert.deepEqual(rolesOf('user', 'findMany'), ['admin']);
        });

        it('accepts an array [model, name, role]', () => {
            addAcls(['user', 'findMany', 'admin']);
            assert.deepEqual(rolesOf('user', 'findMany'), ['admin']);
        });

        it('accepts a list of objects', () => {
            addAcls([{ model: 'user', name: 'findMany', role: 'a' }, { model: 'user', name: 'findMany', role: 'b' }]);
            assert.deepEqual(rolesOf('user', 'findMany'), ['a', 'b']);
        });

        it('ignores non-object values', () => {
            addAcls('nope');
            assert.equal(getAclList().size, 0);
        });
    });

    describe('addModel()', () => {
        it('adds several methods with one or many roles', () => {
            addModel('post', [['findMany', '$'], ['create', ['admin', 'editor']]]);
            assert.deepEqual(rolesOf('post', 'findMany'), ['$']);
            assert.deepEqual(rolesOf('post', 'create'), ['admin', 'editor']);
        });
    });

    describe('aclCheck()', () => {
        it('allows everything when aclVerify is false', () => {
            loadConfig({ aclVerify: false });
            assert.doesNotThrow(() => aclCheck('user', 'findMany'));
        });

        it('denies when the model has no ACL', () => {
            assert.throws(() => aclCheck('user', 'findMany', 'admin'), { statusCode: 401 });
        });

        it('denies when the method has no ACL', () => {
            addAcls(['user', 'create', 'admin']);
            assert.throws(() => aclCheck('user', 'findMany', 'admin'), { statusCode: 401 });
        });

        it('"$" allows anonymous users', () => {
            addAcls(['user', 'findMany', '$']);
            assert.doesNotThrow(() => aclCheck('user', 'findMany', undefined));
        });

        it('"*" allows any logged role but not anonymous', () => {
            addAcls(['user', 'findMany', '*']);
            assert.doesNotThrow(() => aclCheck('user', 'findMany', 'guest'));
            assert.throws(() => aclCheck('user', 'findMany', undefined), { statusCode: 401 });
        });

        it('allows only listed roles', () => {
            addAcls(['user', 'findMany', 'admin']);
            assert.doesNotThrow(() => aclCheck('user', 'findMany', 'admin'));
            assert.throws(() => aclCheck('user', 'findMany', 'guest'), { statusCode: 401 });
        });
    });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import parametizer from '../../util/parametizer.js';
import { createReq } from '../helpers/fakes.js';

const schema = {
    type: 'object',
    properties: { id: { type: 'integer' }, name: { type: 'string' } },
};

describe('util/parametizer', () => {
    describe('custom methods (isModel = false)', () => {
        it('returns every accepts property, in schema order, undefined when missing', () => {
            const params = parametizer(createReq(), schema, false);
            assert.deepEqual(Object.keys(params), ['id', 'name']);
            assert.equal(params.id, undefined);
        });

        it('reads JSON from ?params=', () => {
            const query = { params: JSON.stringify({ name: 'bob', id: 2 }) };
            assert.deepEqual(parametizer(createReq({ query }), schema, false), { id: 2, name: 'bob' });
        });

        it('priority: url params > body > query params', () => {
            const req = createReq({
                query: { params: JSON.stringify({ id: 1, name: 'query' }) },
                body: { name: 'body' },
                params: { id: '3' },
            });
            assert.deepEqual(parametizer(req, schema, false), { id: 3, name: 'body' });
        });

        it('keeps extra params not declared in accepts', () => {
            const params = parametizer(createReq({ body: { extra: true } }), schema, false);
            assert.equal(params.extra, true);
        });

        it('ignores req.data (0.2 merged it; breaking change in 1.0)', () => {
            const req = { ...createReq({ body: { name: 'body' } }), data: { name: 'data', extra: 1 } };
            const params = parametizer(req, schema, false);
            assert.equal(params.name, 'body');
            assert.equal('extra' in params, false);
        });
    });

    describe('models (isModel = true)', () => {
        it('moves URL params into where and keeps query where', () => {
            const req = createReq({
                query: { params: JSON.stringify({ where: { name: 'a' } }) },
                params: { id: '5' },
            });
            const params = parametizer(req, schema, true);
            assert.deepEqual(params.where, { name: 'a', id: 5 });
        });

        it('keeps prisma args like take/select from ?params=', () => {
            const query = { params: JSON.stringify({ take: 2, select: { id: true } }) };
            const params = parametizer(createReq({ query }), undefined, true);
            assert.equal(params.take, 2);
            assert.deepEqual(params.select, { id: true });
        });
    });

    it('throws on invalid JSON in ?params=', { todo: 'Should answer 400, today JSON.parse error becomes 500' }, () => {
        const req = createReq({ query: { params: '{bad' } });
        assert.throws(() => parametizer(req, schema, false), { statusCode: 400 });
    });
});

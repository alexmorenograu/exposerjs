import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import validator from '../../util/validator.js';
import { silenceConsole } from '../helpers/fakes.js';

const ERROR = { statusCode: 400 };
const schema = { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] };

describe('util/validator', () => {
    silenceConsole();

    it('does nothing without schema', () => {
        assert.doesNotThrow(() => validator({ any: 1 }, undefined, ERROR));
    });

    it('passes valid data', () => {
        assert.doesNotThrow(() => validator({ id: 1 }, schema, ERROR));
    });

    it('throws the given error on invalid data', () => {
        assert.throws(() => validator({ id: 'x' }, schema, ERROR), err => err === ERROR);
    });
});

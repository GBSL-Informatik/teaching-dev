import { describe, expect, it } from 'vitest';
import { searchRegex } from '../searchRegex';

describe('searchRegex', () => {
    it('uses a valid filter as a case-insensitive regex', () => {
        const regex = searchRegex('^/docs/.*answer');
        expect(regex.test('/DOCS/gallery/answer/')).toBe(true);
        expect(regex.test('/blog/answer/')).toBe(false);
    });

    it('matches an invalid regex literally', () => {
        expect(searchRegex('\\').test('a\\b')).toBe(true);
        expect(searchRegex('(').test('foo(bar')).toBe(true);
        expect(searchRegex('(').test('foobar')).toBe(false);
    });
});

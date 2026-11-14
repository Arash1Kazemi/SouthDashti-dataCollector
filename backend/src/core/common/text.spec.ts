import { normalizeText } from './text';

describe('normalizeText', () => {
    it('maps Arabic yeh and kaf to Persian', () => {
        expect(normalizeText('\u064A\u0643')).toBe('\u06CC\u06A9');
    });

    it('collapses spaces and trims', () => {
        expect(normalizeText('  a   b \t c  ')).toBe('a b c');
    });

    it('keeps a single ZWNJ and drops other zero-width characters', () => {
        expect(normalizeText('a\u200C\u200Cb\u200Bc')).toBe('a\u200Cbc');
    });

    it('keeps line breaks but strips spaces around them', () => {
        expect(normalizeText('a  \n  b')).toBe('a\nb');
    });
});

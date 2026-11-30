/**
 * Normalises contributor-typed text so the same word is always stored the same way:
 * Arabic yeh/kaf → Persian, Arabic-Indic and Persian digits left alone, runs of
 * whitespace collapsed, ends trimmed. ZWNJ (U+200C) is kept: it is meaningful in
 * Persian-script spelling.
 */
export function normalizeText(input: string): string {
    return input
        .replace(/\u064A/g, '\u06CC') // Arabic yeh -> Persian yeh
        .replace(/\u0649/g, '\u06CC') // Arabic alef maksura -> Persian yeh
        .replace(/\u0643/g, '\u06A9') // Arabic kaf -> Persian kaf
        .replace(/\u200B|\u200D|\uFEFF/g, '') // zero-width space / joiner / BOM
        .replace(/\u200C{2,}/g, '\u200C')
        .replace(/[ \t\u00A0]+/g, ' ')
        .replace(/\s*\n\s*/g, '\n')
        .trim();
}

/** True when nothing is left once the text is normalized (only spaces, zero-width characters…). */
export function isBlankText(input: string): boolean {
    return normalizeText(input) === '';
}

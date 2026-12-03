import { escapeRegExp } from 'es-toolkit/string';

/**
 * Case-insensitive regex for a user-entered search filter.
 * Falls back to a literal match when the filter is not a valid regex.
 */
export const searchRegex = (filter: string): RegExp => {
    try {
        return new RegExp(filter, 'i');
    } catch {
        return new RegExp(escapeRegExp(filter), 'i');
    }
};

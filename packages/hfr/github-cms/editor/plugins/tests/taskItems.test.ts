import { inputRules } from 'prosemirror-inputrules';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../../markdown';
import { startTaskRule } from '../taskItems';
import { typeText } from './typeText';

const plugin = inputRules({ rules: [startTaskRule] });

/** types the text character by character at the end of the document's first textblock */
const typeInto = (source: string, text: string): string => {
    const { doc } = parseMarkdown(source);
    let cursor = -1;
    doc.descendants((node, pos) => {
        if (cursor < 0 && node.isTextblock) {
            cursor = pos + 1 + node.content.size;
        }
        return cursor < 0;
    });
    const state = EditorState.create({
        doc,
        plugins: [plugin],
        selection: TextSelection.create(doc, cursor)
    });
    return serializeMarkdown(typeText(plugin, state, text).doc);
};

describe('startTaskRule', () => {
    it('adds a checkbox to an item of a bullet list', () => {
        expect(typeInto('- \n', '[ ] todo')).toBe('- [ ] todo\n');
        expect(typeInto('- \n', '[] todo')).toBe('- [ ] todo\n');
        expect(typeInto('- \n', '[x] done')).toBe('- [x] done\n');
    });

    it('does not apply to ordered lists', () => {
        expect(typeInto('1. \n', '[ ] x')).toBe('1. \\[ ] x\n');
    });
});

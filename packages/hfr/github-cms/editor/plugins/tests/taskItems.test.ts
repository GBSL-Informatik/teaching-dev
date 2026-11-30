import { inputRules } from 'prosemirror-inputrules';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../../markdown';
import { removeCheckboxAtStart, startTaskRule } from '../taskItems';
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

    it('adds a checkbox to an item of an ordered list', () => {
        expect(typeInto('1. \n', '[ ] todo')).toBe('1. [ ] todo\n');
    });
});

describe('removeCheckboxAtStart', () => {
    /** presses Backspace with the cursor at the start of the first line containing `text` */
    const backspaceBefore = (source: string, text: string) => {
        const { doc } = parseMarkdown(source);
        let cursor = -1;
        doc.descendants((node, pos) => {
            if (cursor < 0 && node.isTextblock && node.textContent.startsWith(text)) {
                cursor = pos + 1;
            }
            return cursor < 0;
        });
        let state = EditorState.create({ doc, selection: TextSelection.create(doc, cursor) });
        const isApplied = removeCheckboxAtStart(state, (tr) => {
            state = state.apply(tr);
        });
        return isApplied ? serializeMarkdown(state.doc) : null;
    };

    it('removes the checkbox of the item only', () => {
        expect(backspaceBefore('- [ ] A\n- [x] B\n', 'B')).toBe('- [ ] A\n- B\n');
    });

    it('does not apply to items without checkbox or after the start', () => {
        expect(backspaceBefore('- A\n', 'A')).toBeNull();
        expect(backspaceBefore('- [ ] A\n\n  B\n', 'B')).toBeNull();
    });
});

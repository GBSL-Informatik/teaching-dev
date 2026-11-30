import { inputRules } from 'prosemirror-inputrules';
import { type Command, EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../../markdown';
import { removeCheckboxAtStart, splitListItemKeepingTask, startTaskRule, toggleTaskList } from '../taskItems';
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

/** runs the command with the cursor after (or before) the first occurrence of `text` */
const runAt = (command: Command, source: string, text: string, side: 'before' | 'after' = 'after') => {
    const { doc } = parseMarkdown(source);
    let cursor = -1;
    doc.descendants((node, pos) => {
        if (cursor < 0 && node.isTextblock && node.textContent.includes(text)) {
            const offset = node.textContent.indexOf(text) + (side === 'after' ? text.length : 0);
            cursor = pos + 1 + offset;
        }
        return cursor < 0;
    });
    let state = EditorState.create({ doc, selection: TextSelection.create(doc, cursor) });
    const isApplied = command(state, (tr) => {
        state = state.apply(tr);
    });
    return isApplied ? serializeMarkdown(state.doc) : null;
};

describe('toggleTaskList', () => {
    it('adds checkboxes to the items of the list, ticked items stay ticked', () => {
        expect(runAt(toggleTaskList, '- A\n- [x] B\n', 'A')).toBe('- [ ] A\n- [x] B\n');
        expect(runAt(toggleTaskList, '1. A\n2. B\n', 'B')).toBe('1. [ ] A\n2. [ ] B\n');
    });

    it('removes the checkboxes of a task list', () => {
        expect(runAt(toggleTaskList, '- [ ] A\n- [x] B\n', 'A')).toBe('- A\n- B\n');
    });

    it('changes the innermost list only', () => {
        expect(runAt(toggleTaskList, '- A\n  - B\n', 'B')).toBe('- A\n  - [ ] B\n');
    });

    it('wraps a paragraph in a task list', () => {
        expect(runAt(toggleTaskList, 'Text\n', 'Text')).toBe('- [ ] Text\n');
    });

    it('does not apply to the options of a choice answer', () => {
        const source = '<ChoiceAnswer>\n  Frage\n\n  - A\n  - B\n</ChoiceAnswer>\n';
        expect(runAt(toggleTaskList, source, 'A')).toBeNull();
        expect(runAt(toggleTaskList, '<ChoiceAnswer>\n  Frage\n</ChoiceAnswer>\n', 'Frage')).toBeNull();
    });
});

describe('splitListItemKeepingTask', () => {
    /** presses Enter and types `B` into the new item */
    const splitAndType: Command = (state, dispatch) =>
        splitListItemKeepingTask(state, dispatch && ((tr) => dispatch(tr.insertText('B'))));

    it('adds an unchecked item after a task item', () => {
        expect(runAt(splitAndType, '- [x] A\n', 'A')).toBe('- [x] A\n- [ ] B\n');
    });

    it('adds a plain item after a plain item', () => {
        expect(runAt(splitAndType, '- A\n', 'A')).toBe('- A\n- B\n');
    });
});

describe('removeCheckboxAtStart', () => {
    it('removes the checkbox of the item only', () => {
        expect(runAt(removeCheckboxAtStart, '- [ ] A\n- [x] B\n', 'B', 'before')).toBe('- [ ] A\n- B\n');
    });

    it('does not apply to items without checkbox or after the start', () => {
        expect(runAt(removeCheckboxAtStart, '- A\n', 'A', 'before')).toBeNull();
        expect(runAt(removeCheckboxAtStart, '- [ ] A\n\n  B\n', 'B', 'before')).toBeNull();
    });
});

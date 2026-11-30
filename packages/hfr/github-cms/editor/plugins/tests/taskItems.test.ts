import { inputRules } from 'prosemirror-inputrules';
import { EditorState, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../../markdown';
import { startTaskRule } from '../taskItems';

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
    let state = EditorState.create({ doc, plugins: [plugin], selection: TextSelection.create(doc, cursor) });
    const view = {
        get state() {
            return state;
        },
        composing: false,
        dispatch: (tr) => {
            state = state.apply(tr);
        }
    } as Pick<EditorView, 'state' | 'composing' | 'dispatch'> as EditorView;

    for (const char of text) {
        const { from, to } = state.selection;
        const isHandled = plugin.props.handleTextInput!.call(plugin, view, from, to, char, () => state.tr);
        if (!isHandled) {
            view.dispatch(state.tr.insertText(char));
        }
    }
    return serializeMarkdown(state.doc);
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

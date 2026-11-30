import { history, undo } from 'prosemirror-history';
import { AllSelection, EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../../markdown';
import { keepFrontmatter } from '../keepFrontmatter';

const SOURCE = `---
title: Seite
page_id: 1234
---

# Titel

Absatz
`;

const createState = () => {
    const { doc } = parseMarkdown(SOURCE);
    return EditorState.create({ doc, plugins: [keepFrontmatter(), history()] });
};

const markdownOf = (state: EditorState) => serializeMarkdown(state.doc);

describe('keepFrontmatter', () => {
    it('keeps the frontmatter when everything is deleted', () => {
        const state = createState();
        const tr = state.tr.setSelection(new AllSelection(state.doc)).deleteSelection();
        const { state: updated } = state.applyTransaction(tr);
        expect(markdownOf(updated)).toMatchInlineSnapshot(`
          "---
          title: Seite
          page_id: 1234
          ---
          "
        `);
    });

    it('keeps the frontmatter of a file without content when everything is deleted', () => {
        const { doc } = parseMarkdown('---\npage_id: 1234\n---\n');
        const state = EditorState.create({ doc, plugins: [keepFrontmatter()] });
        const tr = state.tr.setSelection(new AllSelection(state.doc)).deleteSelection();
        const { state: updated } = state.applyTransaction(tr);
        expect(markdownOf(updated)).toContain('page_id: 1234');
    });

    it('restores the content and the frontmatter in one undo step', () => {
        const state = createState();
        const { state: deleted } = state.applyTransaction(
            state.tr.setSelection(new AllSelection(state.doc)).deleteSelection()
        );
        let undone = deleted;
        undo(deleted, (tr) => (undone = deleted.apply(tr)));
        expect(markdownOf(undone)).toBe(markdownOf(state));
    });

    it('deletes the frontmatter when it is deleted on its own', () => {
        const state = createState();
        const frontmatter = state.doc.firstChild!;
        const { state: updated } = state.applyTransaction(state.tr.delete(0, frontmatter.nodeSize));
        expect(markdownOf(updated)).not.toContain('page_id');
        expect(markdownOf(updated)).toContain('# Titel');
    });
});

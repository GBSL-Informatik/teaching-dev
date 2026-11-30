import type { Node } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { schema } from '../schema';

const frontmatterOf = (doc: Node) =>
    doc.firstChild?.type === schema.nodes.frontmatter ? doc.firstChild : null;

/**
 * Keeps the frontmatter when it is deleted together with other content, e.g. by selecting all and
 * deleting: without its `page_id`, docusaurus gives the page a new one, which separates the page
 * from the documents of the students. Deleting only the frontmatter, e.g. with its toolbar, still works.
 * The frontmatter is restored in the same undo step, see prosemirror-history.
 */
export const keepFrontmatter = () =>
    new Plugin({
        appendTransaction: (transactions, oldState, state) => {
            if (!transactions.some((tr) => tr.docChanged)) {
                return null;
            }
            const frontmatter = frontmatterOf(oldState.doc);
            if (!frontmatter || frontmatterOf(state.doc)) {
                return null;
            }
            const contentWithoutFrontmatter = oldState.doc.content.cut(frontmatter.nodeSize);
            if (state.doc.content.eq(contentWithoutFrontmatter)) {
                return null;
            }
            return state.tr.insert(0, frontmatter);
        }
    });

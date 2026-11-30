import type { Node } from 'prosemirror-model';
import { Plugin, type Transaction } from 'prosemirror-state';
import { schema } from '../schema';

const frontmatterOf = (doc: Node) =>
    doc.firstChild?.type === schema.nodes.frontmatter ? doc.firstChild : null;

/** compares the changed ranges, not the documents: a file with only a frontmatter keeps an empty paragraph */
const changesBeyond = (transactions: readonly Transaction[], pos: number) =>
    transactions.some((tr) =>
        tr.mapping.maps.some((map) => {
            let isBeyond = false;
            map.forEach((_from, to) => {
                isBeyond ||= to > pos;
            });
            return isBeyond;
        })
    );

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
            if (!changesBeyond(transactions, frontmatter.nodeSize)) {
                return null;
            }
            return state.tr.insert(0, frontmatter);
        }
    });

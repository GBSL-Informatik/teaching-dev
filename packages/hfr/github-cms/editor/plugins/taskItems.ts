import { InputRule } from 'prosemirror-inputrules';
import type { Node, ResolvedPos } from 'prosemirror-model';
import { splitListItem, wrapInList } from 'prosemirror-schema-list';
import { type Command, type EditorState, Plugin, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { optionList } from '../assessable/choiceAnswer';
import { isChoiceAnswer } from '../assessable/components';
import { schema } from '../schema';
import { createCheckbox } from './checkboxWidget';

const { nodes } = schema;

/** the depth of the innermost list item around the position */
const listItemDepth = ($pos: ResolvedPos) => {
    for (let depth = $pos.depth; depth > 0; depth--) {
        if ($pos.node(depth).type === nodes.list_item) {
            return depth;
        }
    }
    return undefined;
};

/** whether the list at `listDepth` is the option list of a `<ChoiceAnswer>`, it has its own checkboxes */
const isChoiceOptionList = ($pos: ResolvedPos, listDepth: number) => {
    const parent = $pos.node(listDepth - 1);
    return isChoiceAnswer(parent) && optionList(parent)?.list === $pos.node(listDepth);
};

/** the list item whose first line starts at the position, e.g. the item of `- |text` */
const itemStartingAt = ($pos: ResolvedPos) => {
    if ($pos.parentOffset !== 0 || $pos.parent.type !== nodes.paragraph || $pos.depth < 2) {
        return undefined;
    }
    const item = $pos.node(-1);
    const isFirstLine = item.type === nodes.list_item && $pos.index(-1) === 0;
    return isFirstLine ? item : undefined;
};

/** whether the innermost list item around the cursor has a checkbox, e.g. `- [ ] todo` */
export const isInTaskList = (state: EditorState) => {
    const { $from } = state.selection;
    const depth = listItemDepth($from);
    return depth !== undefined && $from.node(depth).attrs.checked !== null;
};

/** adds a checkbox to the items of the list at `listPos` (ticked ones stay ticked) or removes them */
const setTaskItems = (tr: Transaction, listPos: number, isTask: boolean) => {
    const list = tr.doc.nodeAt(listPos)!;
    list.forEach((item, offset) => {
        const checked = isTask ? (item.attrs.checked ?? false) : null;
        tr.setNodeMarkup(listPos + 1 + offset, undefined, { ...item.attrs, checked });
    });
    return tr;
};

/**
 * Adds checkboxes to the items of the list at the cursor, or removes them from a task list.
 * Outside of a list, the selection is wrapped in a task list.
 */
export const toggleTaskList: Command = (state, dispatch, view) => {
    const { $from } = state.selection;
    const depth = listItemDepth($from);
    if (depth === undefined) {
        return wrapInTaskList(state, dispatch, view);
    }
    if (isChoiceOptionList($from, depth - 1)) {
        return false;
    }
    const isTask = $from.node(depth).attrs.checked === null;
    dispatch?.(setTaskItems(state.tr, $from.before(depth - 1), isTask));
    return true;
};

/** wraps the selection in a task list, unless the new list becomes the options of a `<ChoiceAnswer>` */
const wrapInTaskList: Command = (state, dispatch, view) => {
    const wrapped: Transaction[] = [];
    wrapInList(nodes.bullet_list)(state, (tr) => wrapped.push(tr), view);
    const [tr] = wrapped;
    const $wrapped = tr?.selection.$from;
    const itemDepth = $wrapped && listItemDepth($wrapped);
    if (itemDepth === undefined || isChoiceOptionList($wrapped, itemDepth - 1)) {
        return false;
    }
    dispatch?.(setTaskItems(tr, $wrapped.before(itemDepth - 1), true));
    return true;
};

/** like `splitListItem`, an item created at the end of a task item has an unchecked box */
export const splitListItemKeepingTask: Command = (state, dispatch, view) => {
    const { $from } = state.selection;
    // at depth 0, e.g. with a selected node, there is no parent to check
    const item = $from.depth > 0 ? $from.node(-1) : undefined;
    const isTaskItem = item?.type === nodes.list_item && item.attrs.checked !== null;
    return splitListItem(nodes.list_item, isTaskItem ? { checked: false } : undefined)(state, dispatch, view);
};

/**
 * `[ ] ` or `[] ` at the start of a list item adds an unchecked box to the item, `[x] ` a ticked one.
 */
export const startTaskRule = new InputRule(/^\[([ xX]?)\]\s$/, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    const item = itemStartingAt($start);
    if (!item || item.attrs.checked !== null || isChoiceOptionList($start, $start.depth - 2)) {
        return null;
    }
    const checked = match[1].toLowerCase() === 'x';
    return state.tr
        .delete(start, end)
        .setNodeMarkup($start.before(-1), undefined, { ...item.attrs, checked });
});

/** Backspace at the start of a task item removes its checkbox, the item stays in the list */
export const removeCheckboxAtStart: Command = (state, dispatch) => {
    const { $from, empty } = state.selection;
    const item = empty ? itemStartingAt($from) : undefined;
    if (!item || item.attrs.checked === null) {
        return false;
    }
    dispatch?.(state.tr.setNodeMarkup($from.before(-1), undefined, { ...item.attrs, checked: null }));
    return true;
};

const setChecked = (view: EditorView, itemPos: number, checked: boolean) => {
    const item = view.state.doc.nodeAt(itemPos);
    if (item?.type !== nodes.list_item) {
        return;
    }
    view.dispatch(view.state.tr.setNodeMarkup(itemPos, undefined, { ...item.attrs, checked }));
};

/** a checkbox at the start of the item, in its first line when it starts with text */
const checkboxDecoration = (item: Node, itemPos: number) => {
    const checked: boolean = item.attrs.checked;
    const checkboxPos = item.firstChild?.isTextblock ? itemPos + 2 : itemPos + 1;
    const checkbox = (view: EditorView) =>
        createCheckbox({
            checked,
            className: 'cms-task-checkbox',
            onChange: (isChecked) => setChecked(view, itemPos, isChecked)
        });
    return Decoration.widget(checkboxPos, checkbox, {
        side: -1,
        ignoreSelection: true,
        stopEvent: () => true,
        // recreated when the item is ticked, the checkbox is not updated
        key: `task-${checkboxPos}-${checked}`
    });
};

const taskDecorations = (doc: Node) => {
    const decorations: Decoration[] = [];
    // the options of a `<ChoiceAnswer>` have their own checkboxes, see `choiceOptions.ts`
    const optionLists = new Set<Node>();
    doc.descendants((node, pos, parent) => {
        const options = isChoiceAnswer(node) && optionList(node);
        if (options) {
            optionLists.add(options.list);
        }
        const isOption = parent !== null && optionLists.has(parent);
        if (node.type === nodes.list_item && node.attrs.checked !== null && !isOption) {
            decorations.push(checkboxDecoration(node, pos));
        }
        return !node.type.spec.code;
    });
    return DecorationSet.create(doc, decorations);
};

/**
 * Each item of a task list (`- [ ] todo`) gets a checkbox, clicking it ticks the item.
 */
export const taskItems = () =>
    new Plugin<DecorationSet>({
        state: {
            init: (_, state) => taskDecorations(state.doc),
            apply: (tr, decorations) => (tr.docChanged ? taskDecorations(tr.doc) : decorations)
        },
        props: {
            decorations(state) {
                return this.getState(state);
            }
        }
    });

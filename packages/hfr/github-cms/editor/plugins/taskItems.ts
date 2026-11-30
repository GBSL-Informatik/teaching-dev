import { InputRule } from 'prosemirror-inputrules';
import type { Node, ResolvedPos } from 'prosemirror-model';
import { type Command, Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { isChoiceAnswer } from '../assessable/components';
import { schema } from '../schema';

const { nodes } = schema;

/** the list item whose first line starts at the position, e.g. the item of `- |text` */
const itemStartingAt = ($pos: ResolvedPos) => {
    if ($pos.parentOffset !== 0 || $pos.parent.type !== nodes.paragraph || $pos.depth < 2) {
        return undefined;
    }
    const item = $pos.node(-1);
    const isFirstLine = item.type === nodes.list_item && $pos.index(-1) === 0;
    return isFirstLine ? item : undefined;
};

/**
 * `[ ] ` or `[] ` at the start of a list item adds an unchecked box to the item, `[x] ` a ticked one.
 */
export const startTaskRule = new InputRule(/^\[([ xX]?)\]\s$/, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    const item = itemStartingAt($start);
    if (!item || item.attrs.checked !== null) {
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

const createCheckbox = (checked: boolean, onChange: (checked: boolean) => void) => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = checked;
    checkbox.className = 'cms-task-checkbox';
    checkbox.contentEditable = 'false';
    // keep the focus (and selection) where it is
    checkbox.addEventListener('mousedown', (event) => event.preventDefault());
    checkbox.addEventListener('change', () => onChange(checkbox.checked));
    return checkbox;
};

/** a checkbox at the start of the item, in its first line when it starts with text */
const checkboxDecoration = (item: Node, itemPos: number) => {
    const checked: boolean = item.attrs.checked;
    const checkboxPos = item.firstChild?.isTextblock ? itemPos + 2 : itemPos + 1;
    const checkbox = (view: EditorView) =>
        createCheckbox(checked, (isChecked) => setChecked(view, itemPos, isChecked));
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
    doc.descendants((node, pos) => {
        if (node.type === nodes.list_item && node.attrs.checked !== null) {
            decorations.push(checkboxDecoration(node, pos));
        }
        // the options of a `<ChoiceAnswer>` have their own checkboxes, see `choiceOptions.ts`
        return !node.type.spec.code && !isChoiceAnswer(node);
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

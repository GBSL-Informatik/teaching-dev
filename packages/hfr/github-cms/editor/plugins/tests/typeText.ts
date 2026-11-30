import type { EditorState, Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** types the text character by character at the cursor, handled by the plugin or inserted */
export const typeText = (plugin: Plugin, initial: EditorState, text: string) => {
    let state = initial;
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
    return state;
};

import { defineClientExtension } from '@tdev/pyodide-code/extensions';
import type { TurtleFrame } from './protocol';
import EditorOutput from './src/components/EditorOutput';
import TurtleStore from './src/stores/TurtleStore';

export default defineClientExtension<TurtleFrame, TurtleStore>({
    createStore: (context) => new TurtleStore(context),
    handleMessage: (store, { editorId, code, payload }) => {
        store.useScreen(code.documentRootId).receive(editorId, payload);
    },
    EditorOutput
});

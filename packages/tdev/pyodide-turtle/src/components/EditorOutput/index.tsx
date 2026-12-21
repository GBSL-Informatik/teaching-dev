import { useFullscreenTargetId } from '@tdev-hooks/useFullscreenTargetId';
import type { EditorOutputProps } from '@tdev/pyodide-code/extensions';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { useLastPointerDown } from '../../hooks/useLastPointerDown';
import type TurtleStore from '../../stores/TurtleStore';
import TurtleWindow from '../TurtleWindow';

/**
 * Opens a window once the editor's code draws, unless the page places the screen.
 * Its title bar is under the pointer that started the program, so the window can be moved right away.
 */
const EditorOutput = observer(({ code, store }: EditorOutputProps<TurtleStore>) => {
    const screen = store.screens.get(code.documentRootId);
    // The editor's wrapper element, which also receives the click on its run button.
    const editorElementId = useFullscreenTargetId();
    const lastPointerDown = useLastPointerDown(editorElementId);

    useEffect(() => store.retain(code.documentRootId), [store, code.documentRootId]);

    if (!screen?.isWindowOpen || store.isPlaced(screen.id)) {
        return null;
    }
    return <TurtleWindow screen={screen} openAt={lastPointerDown} />;
});

export default EditorOutput;

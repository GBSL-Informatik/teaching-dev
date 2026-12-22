import { useFullscreenTargetId } from '@tdev-hooks/useFullscreenTargetId';
import { useStore } from '@tdev-hooks/useStore';
import type { EditorOutputProps } from '@tdev/pyodide-code/extensions';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import type TurtleStore from '../../stores/TurtleStore';
import TurtleWindow from '../TurtleWindow';

/**
 * Opens a window next to the editor once its code draws, unless the page places the screen.
 * Editors of the same document root share a screen: only the editor that drew last opens the window.
 * In fullscreen mode the placed screen is hidden, so the window opens anyway.
 */
const EditorOutput = observer(({ code, store }: EditorOutputProps<TurtleStore>) => {
    const screen = store.screens.get(code.documentRootId);
    const viewStore = useStore('viewStore');
    const fullscreenTargetId = useFullscreenTargetId();

    useEffect(() => store.showEditor(code), [store, code]);

    if (!screen?.isWindowOpen || screen.editorId !== code.id) {
        return null;
    }
    // Only editors with a placed screen observe the fullscreen state, so toggling it re-renders no others.
    if (store.isPlaced(screen.id) && !viewStore.isFullscreenTarget(fullscreenTargetId)) {
        return null;
    }
    return <TurtleWindow screen={screen} />;
});

export default EditorOutput;

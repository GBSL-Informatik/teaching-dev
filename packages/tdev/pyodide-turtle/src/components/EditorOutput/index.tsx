import { useFullscreenTargetId } from '@tdev-hooks/useFullscreenTargetId';
import { useStore } from '@tdev-hooks/useStore';
import type { EditorOutputProps } from '@tdev/pyodide-code/extensions';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import type TurtleStore from '../../stores/TurtleStore';
import TurtleWindow from '../TurtleWindow';

/**
 * Opens a window next to the editor once its code draws, unless the page places the screen.
 * In fullscreen mode the placed screen is hidden, so the window opens anyway.
 */
const EditorOutput = observer(({ code, store }: EditorOutputProps<TurtleStore>) => {
    const screen = store.screens.get(code.documentRootId);
    const viewStore = useStore('viewStore');
    const isFullscreen = viewStore.isFullscreenTarget(useFullscreenTargetId());

    useEffect(() => store.retain(code.documentRootId), [store, code.documentRootId]);

    if (!screen?.isWindowOpen) {
        return null;
    }
    if (store.isPlaced(screen.id) && !isFullscreen) {
        return null;
    }
    return <TurtleWindow screen={screen} />;
});

export default EditorOutput;

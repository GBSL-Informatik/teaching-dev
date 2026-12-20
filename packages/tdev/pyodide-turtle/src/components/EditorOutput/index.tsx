import type { EditorOutputProps } from '@tdev/pyodide-code/extensions';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import type TurtleStore from '../../stores/TurtleStore';
import TurtleWindow from '../TurtleWindow';

/** Opens a window next to the editor once its code draws, unless the page places the screen. */
const EditorOutput = observer(({ code, store }: EditorOutputProps<TurtleStore>) => {
    const screen = store.screens.get(code.documentRootId);

    useEffect(() => store.retain(code.documentRootId), [store, code.documentRootId]);

    if (!screen?.isWindowOpen || store.isPlaced(screen.id)) {
        return null;
    }
    return <TurtleWindow screen={screen} />;
});

export default EditorOutput;

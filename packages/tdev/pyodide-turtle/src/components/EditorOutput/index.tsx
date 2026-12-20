import type { EditorOutputProps } from '@tdev/pyodide-code/extensions';
import { observer } from 'mobx-react-lite';
import type TurtleStore from '../../stores/TurtleStore';
import TurtleWindow from '../TurtleWindow';

/** Opens a window next to the editor once its code draws, unless the page places the screen. */
const EditorOutput = observer(({ code, store }: EditorOutputProps<TurtleStore>) => {
    const screen = store.screens.get(code.documentRootId);
    if (!screen?.isWindowOpen || store.isPlaced(screen.id)) {
        return null;
    }
    const handleClose = () => {
        screen.closeWindow();
        code.stopExecution();
    };
    return <TurtleWindow screen={screen} onClose={handleClose} />;
});

export default EditorOutput;

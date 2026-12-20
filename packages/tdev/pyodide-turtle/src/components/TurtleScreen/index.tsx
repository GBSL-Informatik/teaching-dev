import { mdiTurtle } from '@mdi/js';
import Icon from '@mdi/react';
import { useExtensionStore } from '@tdev/pyodide-code/hooks/useExtensionStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import turtleExtension from '../../../client';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import TurtleWindow from '../TurtleWindow';
import styles from './styles.module.scss';

interface Props {
    /** The `id` of the Pyodide code block whose turtle draws here. */
    editor: string;
    /** Shows the screen as a movable window instead of a fixed element of the page. */
    floating?: boolean;
    className?: string;
}

/** Places the turtle screen of an editor on the page; the editor then opens no window of its own. */
const TurtleScreen = observer(({ editor, floating, className }: Props) => {
    const store = useExtensionStore(turtleExtension);
    const screen = store.useScreen(editor);

    useEffect(() => store.place(editor), [store, editor]);

    if (floating) {
        const handleClose = () => screen.closeWindow();
        return screen.isWindowOpen ? <TurtleWindow screen={screen} onClose={handleClose} /> : null;
    }
    return (
        <div className={clsx(styles.screen, className)}>
            {screen.hasDrawing ? (
                <>
                    <TurtleCanvas screen={screen} />
                    <div className={styles.actions}>
                        <Actions screen={screen} />
                    </div>
                </>
            ) : (
                <div className={styles.placeholder} role="img" aria-label="Turtle-Grafik (leer)">
                    <Icon path={mdiTurtle} size={2} />
                </div>
            )}
        </div>
    );
});

export default TurtleScreen;

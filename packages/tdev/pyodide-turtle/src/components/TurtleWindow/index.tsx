import { mdiClose } from '@mdi/js';
import Button from '@tdev-components/documents/CodeEditor/Button';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Draggable from 'react-draggable';
import type Screen from '../../models/Screen';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
}

/** Page coordinates of the anchor's top right corner, where the window opens. */
const anchorPosition = (anchor: HTMLElement) => {
    const bounds = anchor.getBoundingClientRect();
    return { left: bounds.right + window.scrollX, top: bounds.top + window.scrollY };
};

/**
 * A floating window that can be moved by its title bar, as Brython's turtle output.
 * It is rendered into the body, since the editor clips its content.
 */
const TurtleWindow = observer(({ screen }: Props) => {
    const nodeRef = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);
    const position = useMemo(() => anchor && anchorPosition(anchor), [anchor]);
    const handleClose = () => screen.close();
    return (
        <div ref={setAnchor}>
            {position &&
                createPortal(
                    <Draggable
                        nodeRef={nodeRef as RefObject<HTMLDivElement>}
                        handle={`.${styles.header}`}
                        // Buttons in the title bar must receive their clicks, also on touch devices.
                        cancel="button"
                    >
                        <div className={styles.window} ref={nodeRef} style={position}>
                            <div className={styles.header}>
                                <span className={styles.title}>{screen.title || 'Turtle'}</span>
                                <Actions screen={screen} className={styles.button} />
                                <Button
                                    icon={mdiClose}
                                    title="Schliessen"
                                    onClick={handleClose}
                                    className={styles.button}
                                />
                            </div>
                            <TurtleCanvas screen={screen} />
                        </div>
                    </Draggable>,
                    document.body
                )}
        </div>
    );
});

export default TurtleWindow;

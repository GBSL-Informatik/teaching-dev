import { mdiClose } from '@mdi/js';
import Button from '@tdev-components/documents/CodeEditor/Button';
import { useStore } from '@tdev-hooks/useStore';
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

/**
 * The element to render the window into: the browser only shows the fullscreen element,
 * so the window must be inside it while the editor is in fullscreen mode.
 */
const portalContainer = (anchor: HTMLElement | null, fullscreenTargetId: string | null): HTMLElement => {
    if (!anchor || !fullscreenTargetId) {
        return document.body;
    }
    const fullscreenElement = document.getElementById(fullscreenTargetId);
    if (fullscreenElement?.contains(anchor)) {
        return fullscreenElement;
    }
    return document.body;
};

/** Coordinates of the anchor's top right corner within the container, where the window opens. */
const anchorPosition = (anchor: HTMLElement, container: HTMLElement) => {
    const bounds = anchor.getBoundingClientRect();
    if (container === document.body) {
        return { left: bounds.right + window.scrollX, top: bounds.top + window.scrollY };
    }
    const origin = container.getBoundingClientRect();
    return {
        left: bounds.right - origin.left + container.scrollLeft,
        top: bounds.top - origin.top + container.scrollTop
    };
};

/**
 * A floating window that can be moved by its title bar, as Brython's turtle output.
 * It is rendered into the body (or the fullscreen element), since the editor clips its content.
 */
const TurtleWindow = observer(({ screen }: Props) => {
    const nodeRef = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);
    const viewStore = useStore('viewStore');
    const container = portalContainer(anchor, viewStore.fullscreenTargetId);
    const position = useMemo(() => anchor && anchorPosition(anchor, container), [anchor, container]);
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
                    container
                )}
        </div>
    );
});

export default TurtleWindow;

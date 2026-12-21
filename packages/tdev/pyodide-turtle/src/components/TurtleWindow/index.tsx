import { mdiClose } from '@mdi/js';
import Button from '@tdev-components/documents/CodeEditor/Button';
import { useStore } from '@tdev-hooks/useStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Draggable from 'react-draggable';
import type { ViewportPoint } from '../../hooks/useLastPointerDown';
import type Screen from '../../models/Screen';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
    /** Opens the window with its title bar under this point, e.g. the pointer that started the program. */
    openAt?: ViewportPoint;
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

/** Where the window opens: the given point, else the anchor's top right corner. */
const openingPoint = (anchor: HTMLElement, openAt?: ViewportPoint): ViewportPoint => {
    if (openAt) {
        return openAt;
    }
    const bounds = anchor.getBoundingClientRect();
    return { x: bounds.right, y: bounds.top };
};

/** Converts a viewport point to coordinates within the container the window is rendered into. */
const toContainer = ({ x, y }: ViewportPoint, container: HTMLElement) => {
    if (container === document.body) {
        return { left: x + window.scrollX, top: y + window.scrollY };
    }
    const origin = container.getBoundingClientRect();
    return { left: x - origin.left + container.scrollLeft, top: y - origin.top + container.scrollTop };
};

const VIEWPORT_MARGIN = 8;

/** How far to move the window sideways so that it lies within the viewport, as far as it fits. */
const viewportCorrection = (bounds: DOMRect): number => {
    const maxRight = document.documentElement.clientWidth - VIEWPORT_MARGIN;
    if (bounds.right > maxRight) {
        return Math.max(maxRight - bounds.right, VIEWPORT_MARGIN - bounds.left);
    }
    if (bounds.left < VIEWPORT_MARGIN) {
        return VIEWPORT_MARGIN - bounds.left;
    }
    return 0;
};

/**
 * A floating window that can be moved by its title bar, as Brython's turtle output.
 * It is rendered into the body (or the fullscreen element), since the editor clips its content.
 */
const TurtleWindow = observer(({ screen, openAt: requestedOpenAt }: Props) => {
    const nodeRef = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);
    // Later pointer presses must not move the open window.
    const [openAt] = useState(requestedOpenAt);
    const viewStore = useStore('viewStore');
    const container = portalContainer(anchor, viewStore.fullscreenTargetId);
    const position = useMemo(
        () => anchor && toContainer(openingPoint(anchor, openAt), container),
        [anchor, openAt, container]
    );
    const [shiftX, setShiftX] = useState(0);

    // The window's width is only known once it is rendered: move it back into the viewport then.
    useLayoutEffect(() => {
        const bounds = nodeRef.current?.getBoundingClientRect();
        if (bounds) {
            setShiftX((shift) => shift + viewportCorrection(bounds));
        }
    }, [position]);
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
                        <div
                            className={clsx(styles.window, openAt && styles.underPointer)}
                            ref={nodeRef}
                            style={{ left: position.left + shiftX, top: position.top }}
                        >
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

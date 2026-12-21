import { mdiClose } from '@mdi/js';
import Button from '@tdev-components/documents/CodeEditor/Button';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Draggable from 'react-draggable';
import type Screen from '../../models/Screen';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
}

/** A point in viewport coordinates, as `clientX` and `clientY`. */
interface ViewportPoint {
    x: number;
    y: number;
}

/**
 * The element to render the window into, the top layer around the editor: the browser only shows
 * the fullscreen element, and a modal popup (reactjs-popup, as the personal space) covers the page.
 */
const portalContainer = (anchor: HTMLElement | null, fullscreenTargetId: string | null): HTMLElement => {
    if (!anchor) {
        return document.body;
    }
    const fullscreenElement = fullscreenTargetId && document.getElementById(fullscreenTargetId);
    if (fullscreenElement && fullscreenElement.contains(anchor)) {
        return fullscreenElement;
    }
    return anchor.closest<HTMLElement>('.popup-overlay') ?? document.body;
};

/**
 * Where the window's top right corner opens: right below the toolbar of the editor around the anchor,
 * so the pointer that clicked "run" can grab the window right away; else at the anchor.
 */
const openingPoint = (anchor: HTMLElement): ViewportPoint => {
    // The toolbar is the first child of the editor, see CodeEditor/Editor.
    const toolbar = anchor.closest('.live-code-editor')?.firstElementChild;
    if (toolbar) {
        const bounds = toolbar.getBoundingClientRect();
        return { x: bounds.right, y: bounds.bottom };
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

/**
 * How far to move the window sideways so that it lies within the viewport. If it does not fit,
 * the right edge stays visible, since the close button is there.
 */
const viewportCorrection = (bounds: DOMRect): number => {
    const maxRight = document.documentElement.clientWidth - VIEWPORT_MARGIN;
    if (bounds.right > maxRight) {
        return maxRight - bounds.right;
    }
    if (bounds.left < VIEWPORT_MARGIN) {
        return Math.min(VIEWPORT_MARGIN - bounds.left, maxRight - bounds.right);
    }
    return 0;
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
    const position = useMemo(
        () => anchor && toContainer(openingPoint(anchor), container),
        [anchor, container]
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
                            className={styles.window}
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

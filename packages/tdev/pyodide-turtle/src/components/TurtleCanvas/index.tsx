import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import type Screen from '../../models/Screen';
import CanvasRenderer from '../../rendering/CanvasRenderer';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
    /** Enlarges the canvas to its parent, which must be a size container (`container-type: size`). */
    fill?: boolean;
}

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];

const TurtleCanvas = observer(({ screen, fill }: Props) => {
    const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

    useEffect(() => {
        if (!canvas) {
            return;
        }
        const detachRenderer = screen.attachRenderer(new CanvasRenderer(canvas));
        // The renderer draws at the displayed size, so an enlarged canvas stays sharp.
        const resizeObserver = new ResizeObserver(() => screen.requestFrame());
        resizeObserver.observe(canvas);
        return () => {
            resizeObserver.disconnect();
            detachRenderer();
        };
    }, [canvas, screen]);

    const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
        event.currentTarget.focus({ preventScroll: true });
        const bounds = event.currentTarget.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) {
            return;
        }
        const left = (event.clientX - bounds.left) / bounds.width;
        const top = (event.clientY - bounds.top) / bounds.height;
        // Only the left button (Tk's button 1) fires click events.
        screen.handleClick(left, top, 1);
    };

    const emitKey = (event: KeyboardEvent<HTMLCanvasElement>, type: 'keypress' | 'keyrelease') => {
        if (!screen.isConnected) {
            return;
        }
        if (SCROLL_KEYS.includes(event.key)) {
            event.preventDefault();
        }
        screen.handleKey(type, event.key);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => emitKey(event, 'keypress');
    const handleKeyUp = (event: KeyboardEvent<HTMLCanvasElement>) => emitKey(event, 'keyrelease');

    return (
        <canvas
            ref={setCanvas}
            className={clsx(styles.canvas, fill && styles.fill)}
            style={
                {
                    '--tdev-turtle-width': `${screen.width}px`,
                    '--tdev-turtle-ratio': screen.width / screen.height
                } as CSSProperties
            }
            role="img"
            aria-label={screen.title || 'Turtle-Grafik'}
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
        >
            {screen.title || 'Turtle-Grafik'}
        </canvas>
    );
});

export default TurtleCanvas;

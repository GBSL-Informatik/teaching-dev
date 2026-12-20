import { observer } from 'mobx-react-lite';
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type Screen from '../../models/Screen';
import CanvasRenderer from '../../rendering/CanvasRenderer';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
}

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];

const TurtleCanvas = observer(({ screen }: Props) => {
    const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

    useEffect(() => {
        if (!canvas) {
            return;
        }
        return screen.attachRenderer(new CanvasRenderer(canvas));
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
            className={styles.canvas}
            style={{ aspectRatio: `${screen.width} / ${screen.height}`, width: screen.width }}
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

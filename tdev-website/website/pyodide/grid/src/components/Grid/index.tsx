import { mdiGrid } from '@mdi/js';
import Icon from '@mdi/react';
import { useExtensionStore } from '@tdev/pyodide-code/hooks/useExtensionStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import gridExtension from '../../../client';
import GridRenderer from '../../rendering/GridRenderer';
import styles from './styles.module.scss';

interface GridProps {
    gridId: string;
    /** Display width, e.g. `300` (px) or `'20em'`. Never exceeds the available width. */
    width?: number | string;
    /** Text picture shown until Python renders, same format as `Grid.from_text()`. */
    picture?: string;
    /** Colors per character of `picture`; `bg` colors unknown characters and padding. */
    colors?: Record<string, string>;
    className?: string;
}

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];

const Grid = observer(({ gridId, width, picture, colors, className }: GridProps) => {
    const store = useExtensionStore(gridExtension);
    const grid = store.useGrid(gridId);
    const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

    useEffect(() => {
        if (!canvas) {
            return;
        }
        return grid.attachRenderer(new GridRenderer(canvas));
    }, [canvas, grid]);

    useEffect(() => {
        if (!picture) {
            return;
        }
        // An invalid picture in the MDX must not take down the page.
        try {
            grid.showDefault(picture, colors);
        } catch (error) {
            console.error(`Grid ${gridId}: invalid default picture.`, error);
        }
    }, [grid, gridId, picture, colors]);

    const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
        event.currentTarget.focus({ preventScroll: true });
        const bounds = event.currentTarget.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) {
            return;
        }
        const x = ((event.clientX - bounds.left) / bounds.width) * grid.cols;
        const y = ((event.clientY - bounds.top) / bounds.height) * grid.rows;
        grid.handleClick(x, y);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
        if (!grid.isConnected) {
            return;
        }
        if (SCROLL_KEYS.includes(event.key)) {
            event.preventDefault();
        }
        grid.handleKey(event.key);
    };

    return (
        <div className={clsx(styles.container, className)}>
            {!grid.hasFrame && !picture && (
                <div className={styles.placeholder} role="img" aria-label={`Gitter ${gridId} (leer)`}>
                    <Icon path={mdiGrid} size={2} />
                </div>
            )}
            {/* Stays mounted while empty so the renderer is attached when the first frame arrives. */}
            <canvas
                ref={setCanvas}
                className={clsx(styles.grid, !grid.hasFrame && styles.hidden)}
                style={{ width }}
                role="img"
                aria-label={`Gitter ${gridId}`}
                tabIndex={0}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
            >
                Gitter {gridId}
            </canvas>
        </div>
    );
});

export default Grid;

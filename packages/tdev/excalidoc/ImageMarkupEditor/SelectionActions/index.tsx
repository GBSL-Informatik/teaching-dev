import type * as ExcalidrawLib from '@excalidraw/excalidraw';
import type { ExcalidrawTextElement } from '@excalidraw/excalidraw/element/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { mdiDraw, mdiFormatFontSizeDecrease, mdiFormatFontSizeIncrease, mdiMinus, mdiPlus } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { getSelectedStrokeElements } from '../helpers/getSelectedStrokeElements';
import restoreElementsWith from '../helpers/restoreElementsWith';
import { updatedStrokeWidth } from '../helpers/strokeWidth';
import toggleFreedrawPressure from '../helpers/toggleFreedrawPressure';
import updateElementsWith from '../helpers/updateElementsWith';
import { FreedrawPressureState, SelectionState } from '../hooks/useSelectionState';
import styles from './styles.module.scss';

interface Props {
    api: ExcalidrawImperativeAPI;
    restoreFn: typeof ExcalidrawLib.restoreElements;
    selection: SelectionState;
}

const PRESSURE_COLORS: Record<NonNullable<FreedrawPressureState>, string> = {
    on: 'primary',
    partial: 'orange',
    off: 'grey'
};

const SelectionActions = (props: Props) => {
    const { api, restoreFn, selection } = props;
    const { freedrawState, showLineActions, selectedTextId } = selection;

    const handleStrokeWidth = (direction: 'increase' | 'decrease') => {
        const selectedStrokes = getSelectedStrokeElements(api);
        if (selectedStrokes.length === 0) {
            return;
        }
        updateElementsWith(api, selectedStrokes, (e) => ({
            strokeWidth: updatedStrokeWidth(e.strokeWidth, direction)
        }));
    };

    const handleFontSize = (factor: number) => {
        if (!selectedTextId) {
            return;
        }
        restoreElementsWith(restoreFn, api, [{ id: selectedTextId }], (e) => ({
            fontSize: (e as ExcalidrawTextElement).fontSize * factor
        }));
    };

    return (
        <>
            {freedrawState && (
                <div className={styles.actions}>
                    <Button
                        icon={mdiDraw}
                        color={PRESSURE_COLORS[freedrawState]}
                        title={`Stiftdruck ${freedrawState === 'off' ? 'aktivieren' : 'deaktivieren'}.`}
                        onClick={() => toggleFreedrawPressure(api, freedrawState)}
                    />
                </div>
            )}
            {showLineActions && (
                <div className={styles.actions}>
                    <Button
                        icon={mdiMinus}
                        title="Linienbreite verringern"
                        color="black"
                        onClick={() => handleStrokeWidth('decrease')}
                    />
                    <Button
                        icon={mdiPlus}
                        title="Linienbreite vergrössern"
                        color="black"
                        onClick={() => handleStrokeWidth('increase')}
                    />
                </div>
            )}
            {selectedTextId && (
                <div className={styles.actions}>
                    <Button
                        icon={mdiFormatFontSizeDecrease}
                        color="black"
                        title="Schriftgrösse verringern"
                        onClick={() => handleFontSize(1 / 1.2)}
                    />
                    <Button
                        icon={mdiFormatFontSizeIncrease}
                        title="Schriftgrösse vergrössern"
                        color="black"
                        onClick={() => handleFontSize(1.2)}
                    />
                </div>
            )}
        </>
    );
};

export default SelectionActions;

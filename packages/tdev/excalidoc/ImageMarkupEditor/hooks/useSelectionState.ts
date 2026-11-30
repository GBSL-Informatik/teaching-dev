import type { ExcalidrawFreeDrawElement } from '@excalidraw/excalidraw/element/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import React from 'react';
import { getSelectedStrokeElements } from '../helpers/getSelectedStrokeElements';
import getSelectedTextElementId from '../helpers/getSelectedTextElementId';

export type FreedrawPressureState = 'off' | 'partial' | 'on' | null;

export interface SelectionState {
    showLineActions: boolean;
    selectedTextId: string | null;
    freedrawState: FreedrawPressureState;
}

const EMPTY_SELECTION: SelectionState = {
    showLineActions: false,
    selectedTextId: null,
    freedrawState: null
};

export const hasSelectionActions = (selection: SelectionState) => {
    return selection.showLineActions || !!selection.selectedTextId || !!selection.freedrawState;
};

const getFreedrawPressureState = (freedrawElements: ExcalidrawFreeDrawElement[]): FreedrawPressureState => {
    if (freedrawElements.length === 0) {
        return null;
    }
    const hasPressure = (e: ExcalidrawFreeDrawElement) => e.simulatePressure || e.pressures.length > 0;
    if (freedrawElements.every(hasPressure)) {
        return 'on';
    }
    return freedrawElements.some(hasPressure) ? 'partial' : 'off';
};

const getSelectionState = (api: ExcalidrawImperativeAPI): SelectionState => {
    const strokeElements = getSelectedStrokeElements(api);
    const freedrawElements = strokeElements.filter(
        (e): e is ExcalidrawFreeDrawElement => e.type === 'freedraw'
    );
    return {
        showLineActions: strokeElements.length > 0,
        selectedTextId: getSelectedTextElementId(api),
        freedrawState: getFreedrawPressureState(freedrawElements)
    };
};

const isSameSelection = (a: SelectionState, b: SelectionState) => {
    return (
        a.showLineActions === b.showLineActions &&
        a.selectedTextId === b.selectedTextId &&
        a.freedrawState === b.freedrawState
    );
};

/**
 * Tracks which quick actions apply to the current selection of the excalidraw scene.
 */
const useSelectionState = (api: ExcalidrawImperativeAPI | null | undefined) => {
    const [selection, setSelection] = React.useState<SelectionState>(EMPTY_SELECTION);

    React.useEffect(() => {
        if (!api) {
            return;
        }
        // onChange fires on every scene and pointer update: keep the previous state to avoid re-renders
        const updateSelection = () => {
            const next = getSelectionState(api);
            setSelection((current) => (isSameSelection(current, next) ? current : next));
        };
        updateSelection();
        return api.onChange(updateSelection);
    }, [api]);

    return selection;
};

export default useSelectionState;

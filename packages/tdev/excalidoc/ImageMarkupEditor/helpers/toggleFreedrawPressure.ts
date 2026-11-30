import type { ExcalidrawFreeDrawElement } from '@excalidraw/excalidraw/element/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { FreedrawPressureState } from '../hooks/useSelectionState';
import { getSelectedStrokeElements } from './getSelectedStrokeElements';
import updateElementsWith from './updateElementsWith';

/**
 * Disabled pressures are kept in the customData, so that they can be restored later.
 */
const toggleFreedrawPressure = (api: ExcalidrawImperativeAPI, freedrawState: FreedrawPressureState) => {
    const freedrawElements = getSelectedStrokeElements(api).filter((e) => e.type === 'freedraw');
    if (freedrawState === 'off') {
        return updateElementsWith<ExcalidrawFreeDrawElement>(api, freedrawElements, (e) => {
            const cData = { ...(e.customData || {}) };
            const pressures = e.customData?.pressures || [];
            delete cData.pressures;
            return {
                simulatePressure: pressures.length === 0,
                pressures: pressures,
                customData: cData
            };
        });
    }
    return updateElementsWith<ExcalidrawFreeDrawElement>(api, freedrawElements, (e) => ({
        simulatePressure: false,
        pressures: [],
        customData:
            e.pressures.length > 0 ? { ...(e.customData || {}), pressures: e.pressures } : e.customData
    }));
};

export default toggleFreedrawPressure;

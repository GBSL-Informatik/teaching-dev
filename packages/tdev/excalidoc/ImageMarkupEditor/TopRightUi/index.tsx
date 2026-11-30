import type * as ExcalidrawLib from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI, ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import { mdiContentSave, mdiImageOffOutline } from '@mdi/js';
import Icon from '@mdi/react';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { observer } from 'mobx-react-lite';
import { SelectionState } from '../hooks/useSelectionState';
import ResponsiveToolbar from '../ResponsiveToolbar';
import SelectionActions from '../SelectionActions';
import ChangeSrcPopup from './ChangeSrcPopup';
import UpdateCustomProps from './UpdateCustomProps';

interface Props {
    isMobile: boolean;
    onSave: () => void;
    hasChanges: boolean;
    selection: SelectionState;
    api: ExcalidrawImperativeAPI;
    updateScene: (appState: ExcalidrawInitialDataState) => void;
    restoreFn: typeof ExcalidrawLib.restoreElements;
    hasBGImage: boolean;
}

const TopRightUi = observer((props: Props) => {
    const { hasChanges, api, onSave, hasBGImage } = props;
    return (
        <ResponsiveToolbar isMobile={props.isMobile}>
            {hasBGImage && <ChangeSrcPopup updateScene={props.updateScene} api={api} />}
            {!hasBGImage && (
                <Icon
                    path={mdiImageOffOutline}
                    color="var(--ifm-color-primary)"
                    size={SIZE_S}
                    title="Kein Hintergrundbild vorhanden."
                />
            )}
            <UpdateCustomProps api={api} onSave={onSave} />
            {hasChanges && (
                <Button
                    icon={mdiContentSave}
                    color="green"
                    title="Speichern und schliessen"
                    onClick={() => onSave()}
                />
            )}
            <SelectionActions api={api} restoreFn={props.restoreFn} selection={props.selection} />
        </ResponsiveToolbar>
    );
});

export default TopRightUi;

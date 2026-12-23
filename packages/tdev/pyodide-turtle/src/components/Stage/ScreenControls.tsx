import { mdiLoading, mdiSnowflake, mdiSnowflakeOff, mdiTrashCanOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Confirm } from '@tdev-components/shared/Button/Confirm';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { observer } from 'mobx-react-lite';
import type Session from '../../models/Session';

interface Props {
    session: Session;
}

/** Freezes or clears a shared screen. */
const ScreenControls = observer(({ session }: Props) => {
    const { screen, sharedGroups } = session;
    const { isFrozen, isAwaitingClears } = screen;
    const isShared = sharedGroups.length > 0;
    if (!isShared && screen.visibleRemoteDrawings.length === 0 && !isFrozen) {
        return null;
    }
    const handleToggleFrozen = () => (isFrozen ? session.unfreeze() : session.freeze());
    const handleClear = () => session.clearForAll();
    return (
        <>
            <Button
                icon={isFrozen ? mdiSnowflakeOff : mdiSnowflake}
                size={SIZE_S}
                color="blue"
                noOutline={isFrozen}
                title={
                    isFrozen
                        ? 'Leinwand wieder freigeben: Zeichnungen erscheinen ab dem nächsten Programmstart'
                        : isShared
                          ? 'Leinwand einfrieren und alle Programme stoppen, auch bei den Schüler:innen'
                          : 'Leinwand einfrieren und das eigene Programm stoppen'
                }
                onClick={handleToggleFrozen}
            />
            <Confirm
                icon={isAwaitingClears ? mdiLoading : mdiTrashCanOutline}
                size={SIZE_S}
                color="red"
                title={
                    isShared
                        ? 'Alle Zeichnungen löschen, auch bei den Schüler:innen'
                        : 'Alle Zeichnungen auf dieser Leinwand löschen'
                }
                confirmText={isShared ? 'Bei allen löschen?' : 'Leinwand leeren?'}
                disabled={isFrozen || isAwaitingClears}
                spin={isAwaitingClears}
                onConfirm={handleClear}
            />
        </>
    );
});

export default ScreenControls;

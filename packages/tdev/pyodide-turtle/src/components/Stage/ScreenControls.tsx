import { mdiSnowflake, mdiSnowflakeOff, mdiTrashCanOutline } from '@mdi/js';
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
    const { screen, sharedGroupIds } = session;
    const { isFrozen } = screen;
    if (sharedGroupIds.size === 0 && screen.remoteDrawings.size === 0 && !isFrozen) {
        return null;
    }
    const handleToggleFrozen = () => screen.setFrozen(!isFrozen);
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
                        : 'Leinwand einfrieren: Es wird nichts mehr gezeichnet oder gelöscht'
                }
                onClick={handleToggleFrozen}
            />
            <Confirm
                icon={mdiTrashCanOutline}
                size={SIZE_S}
                color="red"
                title="Alle Zeichnungen löschen, auch bei den Schüler:innen"
                confirmText="Bei allen löschen?"
                disabled={isFrozen}
                onConfirm={handleClear}
            />
        </>
    );
});

export default ScreenControls;

import {
    mdiProjectorScreenOffOutline,
    mdiProjectorScreenOutline,
    mdiSnowflake,
    mdiSnowflakeOff,
    mdiTrashCanOutline
} from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Confirm } from '@tdev-components/shared/Button/Confirm';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { observer } from 'mobx-react-lite';
import type Session from '../../models/Session';

interface Props {
    session: Session;
}

/** Opens the screen of this page for the drawings of others, and freezes or clears it. */
const ScreenControls = observer(({ session }: Props) => {
    const { screen, channel } = session;
    const { isScreenOpen } = channel;
    const { isFrozen } = screen;
    if (!session.canOpenScreen) {
        return null;
    }
    const handleToggleOpen = () => (isScreenOpen ? channel.closeScreen() : channel.openScreen());
    const handleToggleFrozen = () => (isFrozen ? session.unfreeze() : screen.freeze());
    const handleClear = () => session.remove();
    return (
        <>
            <Button
                text={isScreenOpen ? 'Leinwand schliessen' : 'Leinwand öffnen'}
                icon={isScreenOpen ? mdiProjectorScreenOffOutline : mdiProjectorScreenOutline}
                iconSide="left"
                size={SIZE_S}
                color={isScreenOpen ? 'green' : 'primary'}
                noOutline={isScreenOpen}
                disabled={!channel.isJoined && !isScreenOpen}
                title={
                    isScreenOpen
                        ? 'Die Zeichnungen der anderen hier nicht mehr anzeigen'
                        : 'Hier die Zeichnungen aller anzeigen, die sie auf der Leinwand zeigen'
                }
                onClick={handleToggleOpen}
            />
            {isScreenOpen && (
                <>
                    <Button
                        icon={isFrozen ? mdiSnowflakeOff : mdiSnowflake}
                        size={SIZE_S}
                        color="blue"
                        noOutline={isFrozen}
                        title={
                            isFrozen
                                ? 'Einfrieren aufheben und den aktuellen Stand anzeigen'
                                : 'Leinwand einfrieren: Die Programme laufen weiter'
                        }
                        onClick={handleToggleFrozen}
                    />
                    <Confirm
                        icon={mdiTrashCanOutline}
                        size={SIZE_S}
                        color="red"
                        title="Alle Zeichnungen von allen Leinwänden entfernen und das Zeigen beenden"
                        confirmText="Alle Leinwände leeren?"
                        disabled={!channel.isJoined}
                        onConfirm={handleClear}
                    />
                </>
            )}
        </>
    );
});

export default ScreenControls;

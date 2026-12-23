import { mdiCast, mdiCastOff, mdiEraser } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import type Session from '../../models/Session';

interface Props {
    session: Session;
}

/** Switches between running code only locally and also streaming the drawing to the shared screens. */
const StreamSwitch = observer(({ session }: Props) => {
    const studentGroupStore = useStore('studentGroupStore');
    const canStream = studentGroupStore.presentableStudentGroups.length > 0;
    const { isStreaming } = session;

    const handleClick = () => session.setStreaming(!isStreaming);
    const handleClear = () => session.clearOwn();
    return (
        <>
            <Button
                text={isStreaming ? 'Auch remote' : 'Nur lokal'}
                icon={isStreaming ? mdiCast : mdiCastOff}
                iconSide="left"
                size={SIZE_S}
                color={isStreaming ? 'green' : 'secondary'}
                disabled={!canStream && !isStreaming}
                title={
                    canStream || isStreaming
                        ? 'Zeichnung auf die freigegebenen Leinwände übertragen'
                        : 'Für deine Gruppen ist das Präsentieren nicht freigegeben'
                }
                onClick={handleClick}
            />
            {isStreaming && (
                <Button
                    icon={mdiEraser}
                    size={SIZE_S}
                    color="red"
                    title="Eigene Zeichnungen auf allen Leinwänden löschen"
                    onClick={handleClear}
                />
            )}
        </>
    );
});

export default StreamSwitch;

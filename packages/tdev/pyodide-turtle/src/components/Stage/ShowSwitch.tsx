import { mdiCast, mdiCastOff } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { observer } from 'mobx-react-lite';
import type { default as Session, ShowStatus } from '../../models/Session';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/** Why the own drawing cannot be shown right now. */
const OBSTACLES: Partial<Record<ShowStatus, string>> = {
    'read-only': 'Du hast nur Leserechte',
    offline: 'Keine Verbindung',
    'no-screen': 'Keine Leinwand offen',
    'no-other-screen': 'Keine andere Leinwand offen'
};

/** Shows the own drawing on the open screens of others, until it is ended. */
const ShowSwitch = observer(({ session }: Props) => {
    const { sender } = session;
    const { isShowing } = sender;
    const obstacle = isShowing ? undefined : OBSTACLES[session.showStatus];

    const handleClick = () => (isShowing ? sender.end() : sender.show());
    return (
        <>
            <Button
                text={isShowing ? 'Nicht mehr zeigen' : 'Auf Leinwand zeigen'}
                icon={isShowing ? mdiCastOff : mdiCast}
                iconSide="left"
                size={SIZE_S}
                color={isShowing ? 'green' : 'primary'}
                noOutline={isShowing}
                disabled={!!obstacle}
                title={
                    obstacle ??
                    (isShowing
                        ? 'Deine Zeichnung von den Leinwänden entfernen'
                        : 'Deine Zeichnung auf den offenen Leinwänden zeigen')
                }
                onClick={handleClick}
            />
            {obstacle && <span className={styles.hint}>{obstacle}</span>}
        </>
    );
});

export default ShowSwitch;

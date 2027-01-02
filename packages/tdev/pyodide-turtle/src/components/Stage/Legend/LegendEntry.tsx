import { mdiClose } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { useComputed } from '@tdev-hooks/useComputed';
import { useStore } from '@tdev-hooks/useStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import styles from './styles.module.scss';

interface Props {
    userId: string;
    session: Session;
}

const LegendEntry = observer(({ userId, session }: Props) => {
    const { screen } = session;
    const userStore = useStore('userStore');
    const isHighlighted = useComputed(
        () => screen.remoteDrawings.highlightedUserId === userId,
        [screen, userId]
    );
    const name = userStore.find(userId)?.nameShort ?? 'Unbekannt';

    const handleHighlight = () => screen.remoteDrawings.toggleHighlight(userId);
    const handleRemove = () => session.remove(userId);
    return (
        <li className={styles.entry}>
            <button
                type="button"
                className={clsx('badge', isHighlighted ? 'badge--primary' : 'badge--secondary', styles.name)}
                aria-pressed={isHighlighted}
                title="Zeichnung hervorheben"
                onClick={handleHighlight}
            >
                {name}
            </button>
            <Button
                icon={mdiClose}
                size={0.6}
                color="red"
                noBorder
                disabled={!session.channel.isJoined}
                title={`Zeichnung von ${name} entfernen`}
                onClick={handleRemove}
            />
        </li>
    );
});

export default LegendEntry;

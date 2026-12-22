import { useComputed } from '@tdev-hooks/useComputed';
import { useStore } from '@tdev-hooks/useStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type RemoteDrawing from '../../../models/RemoteDrawing';
import type Screen from '../../../models/Screen';
import styles from './styles.module.scss';

interface Props {
    drawing: RemoteDrawing;
    screen: Screen;
}

const LegendEntry = observer(({ drawing, screen }: Props) => {
    const userStore = useStore('userStore');
    const isHighlighted = useComputed(
        () => screen.highlightedUserId === drawing.userId,
        [screen, drawing.userId]
    );
    if (drawing.isEmpty) {
        return null;
    }
    const handleClick = () => screen.toggleHighlight(drawing.userId);
    return (
        <li>
            <button
                type="button"
                className={clsx('badge', isHighlighted ? 'badge--primary' : 'badge--secondary', styles.entry)}
                aria-pressed={isHighlighted}
                title="Zeichnung hervorheben"
                onClick={handleClick}
            >
                {userStore.find(drawing.userId)?.nameShort ?? 'Unbekannt'}
            </button>
        </li>
    );
});

export default LegendEntry;

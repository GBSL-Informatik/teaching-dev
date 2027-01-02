import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import LegendEntry from './LegendEntry';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/**
 * The people whose drawings are on an open screen; selecting one makes their drawing stand out.
 * Takes its space as soon as the screen is open, so the canvas does not move when someone shows a drawing.
 */
const Legend = observer(({ session }: Props) => {
    const { screen, channel } = session;
    if (!channel.isScreenOpen) {
        return null;
    }
    const drawings = screen.remoteDrawings.visible;
    return (
        <div className={styles.legend}>
            {drawings.length === 0 && <span className={styles.hint}>Noch keine Zeichnungen</span>}
            <ul className={styles.entries} aria-label="Personen auf dieser Leinwand">
                {drawings.map((drawing) => (
                    <LegendEntry key={drawing.userId} userId={drawing.userId} session={session} />
                ))}
            </ul>
        </div>
    );
});

export default Legend;

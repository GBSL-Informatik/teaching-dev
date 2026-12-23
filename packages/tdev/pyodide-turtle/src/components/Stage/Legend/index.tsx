import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import LegendEntry from './LegendEntry';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/**
 * The people whose drawings are on a shared screen; selecting one makes their drawing stand out.
 * Takes its space as soon as the screen is shared, so the canvas does not move when someone starts drawing.
 */
const Legend = observer(({ session }: Props) => {
    const { screen, sharedGroups } = session;
    const drawings = screen.visibleRemoteDrawings;
    if (sharedGroups.length === 0 && drawings.length === 0) {
        return null;
    }
    return (
        <div className={styles.legend}>
            {drawings.length === 0 && <span className={styles.hint}>Noch keine Zeichnungen</span>}
            <ul className={styles.entries} aria-label="Personen auf dieser Leinwand">
                {drawings.map((drawing) => (
                    <LegendEntry key={drawing.userId} drawing={drawing} screen={screen} />
                ))}
            </ul>
        </div>
    );
});

export default Legend;

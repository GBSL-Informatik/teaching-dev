import { observer } from 'mobx-react-lite';
import type Screen from '../../../models/Screen';
import LegendEntry from './LegendEntry';
import styles from './styles.module.scss';

interface Props {
    screen: Screen;
}

/** The people whose drawings are on a shared screen; selecting one makes their drawing stand out. */
const Legend = observer(({ screen }: Props) => {
    if (screen.visibleRemoteDrawings.length === 0) {
        return null;
    }
    return (
        <ul className={styles.legend} aria-label="Personen auf dieser Leinwand">
            {screen.visibleRemoteDrawings.map((drawing) => (
                <LegendEntry key={drawing.userId} drawing={drawing} screen={screen} />
            ))}
        </ul>
    );
});

export default Legend;

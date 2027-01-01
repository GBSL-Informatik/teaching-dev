import { Delete } from '@tdev-components/shared/Button/Delete';
import type Activity from '@tdev-models/Activity';
import { observer } from 'mobx-react-lite';

interface Props {
    activity: Activity;
}

const DeleteActivity = observer((props: Props) => {
    const { activity } = props;
    return (
        <Delete
            onDelete={() => activity.destroy()}
            text={''}
            title="Aktivität löschen"
            confirmMessage="Aktivität mit allen Dokumenten aller Personen löschen?"
        />
    );
});

export default DeleteActivity;

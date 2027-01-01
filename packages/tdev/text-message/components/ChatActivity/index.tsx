import type { ActivityContentProps } from '@tdev-models/ActivityType';
import type ChatActivityModel from '@tdev/text-message/models/ChatActivity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import ChatView from '../Chat';
import ClearHistory from '../Chat/ClearHistory';
import styles from './styles.module.scss';

/** The name and the permissions are in the header of the activity page. */
const ChatActivity = observer((props: ActivityContentProps<ChatActivityModel>) => {
    const { activity } = props;
    const header = activity.canManage && (
        <div className={clsx(styles.actions)}>
            <ClearHistory chat={activity.chat} />
        </div>
    );
    return <ChatView chat={activity.chat} header={header} />;
});

export default ChatActivity;

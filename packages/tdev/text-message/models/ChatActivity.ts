import { Activity as ActivityProps } from '@tdev-api/activity';
import Activity from '@tdev-models/Activity';
import type { ActivityStore } from '@tdev-stores/ActivityStore';
import Chat from './Chat';

/** A chat as an activity: its messages are on the activity's document root. */
class ChatActivity extends Activity {
    readonly chat: Chat;

    constructor(props: ActivityProps, store: ActivityStore) {
        super(props, store);
        this.chat = new Chat(this.id, store.root.documentStore);
    }
}

export default ChatActivity;

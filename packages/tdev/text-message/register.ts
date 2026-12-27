import { Access } from '@tdev-api/document';
import { rootStore } from '@tdev-stores/rootStore';
import ChatActivity from './components/ChatActivity';
import ChatActivityModel from './models/ChatActivity';
import { createModel as createTextMessage } from './models/TextMessage';

const register = () => {
    rootStore.documentStore.registerDocumentType({
        type: 'text_message',
        factory: createTextMessage,
        createOnNewRecord: true
    });
    rootStore.activityStore.registerActivityType({
        type: 'simple_chat',
        name: 'Chats',
        description: 'Ein simpler Chat zum Senden und Empfangen von Textnachrichten.',
        // members read the messages of others and write their own
        sharedAccess: Access.RO_DocumentRoot,
        model: ChatActivityModel,
        component: ChatActivity
    });
};

register();

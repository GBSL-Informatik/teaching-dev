import type { TopicMessage } from '@tdev-api/IoEventTypes';
import type { RootStore } from '@tdev-stores/rootStore';
import { action, compareStructural, observable, reaction, runInAction } from 'mobx';
import type { TurtleFrame } from '../../protocol';
import { parseMessage } from '../streaming/parseMessage';
import StreamSender from '../streaming/StreamSender';
import type Screen from './Screen';

/**
 * A visit of the page `/pyodide-turtle/:id`: streams the own drawing to the shared screens of the page,
 * and shows what others stream if a teacher shares this screen.
 */
export default class Session {
    readonly screen: Screen;
    readonly sender: StreamSender;
    private readonly root: RootStore;
    /** Whether the own programs are streamed, from their next start on. */
    @observable accessor isStreaming = false;
    /** The student groups whose members may draw on this screen. */
    readonly sharedGroupIds = observable.set<string>();
    /** Whether the API accepted to send the drawings of the shared groups. */
    @observable accessor isReceiving = false;
    private readonly disposers: (() => void)[];

    constructor(screen: Screen, root: RootStore) {
        this.screen = screen;
        this.root = root;
        this.sender = new StreamSender((data) => root.socketStore.publish({ topic: screen.id, data }));
        this.disposers = [
            reaction(
                () => ({ socketId: root.socketStore.socketId, groupIds: [...this.sharedGroupIds] }),
                ({ groupIds }) => this.updateSubscription(groupIds),
                { equals: compareStructural }
            ),
            reaction(
                () => root.socketStore.actionRequest,
                (request) => {
                    if (request?.type === 'turtle-clear' && request.screenId === screen.id) {
                        this.clearDrawings();
                    }
                }
            )
        ];
    }

    @action
    setStreaming(isStreaming: boolean) {
        this.isStreaming = isStreaming;
        if (!isStreaming) {
            this.sender.stop();
        }
    }

    send(frame: TurtleFrame) {
        if (this.isStreaming) {
            this.sender.send(frame);
        }
    }

    @action
    toggleSharing(groupId: string) {
        if (!this.sharedGroupIds.delete(groupId)) {
            this.sharedGroupIds.add(groupId);
        }
    }

    /** Removes what the own programs drew, here and on the shared screens. */
    clearOwn() {
        this.screen.wipeOwn();
        this.sender.clear();
    }

    /** Clears the page for everyone in the shared groups, also the screens of the students. */
    clearForAll() {
        this.clearDrawings();
        void this.root.socketStore.requestAction([...this.sharedGroupIds], [], {
            type: 'turtle-clear',
            screenId: this.screen.id
        });
    }

    dispose() {
        this.disposers.forEach((dispose) => dispose());
        this.sender.stop();
        this.root.socketStore.unsubscribeTopic(this.screen.id);
        this.screen.removeRemoteDrawings();
    }

    private clearDrawings() {
        this.screen.wipe();
        if (this.isStreaming) {
            // Drawings that are still waiting to be sent would appear on the cleared screens.
            this.sender.clear();
        }
    }

    @action
    private async updateSubscription(groupIds: string[]) {
        const { socketStore } = this.root;
        this.isReceiving = false;
        if (groupIds.length === 0) {
            socketStore.unsubscribeTopic(this.screen.id);
            return;
        }
        const { socketId } = socketStore;
        const isSubscribed = await socketStore.subscribeTopic(
            { topic: this.screen.id, groupIds },
            this.handleMessage
        );
        const isOutdated =
            socketId !== socketStore.socketId || !compareStructural(groupIds, [...this.sharedGroupIds]);
        if (!isOutdated) {
            runInAction(() => (this.isReceiving = isSubscribed));
        }
    }

    private readonly handleMessage = ({ userId, data }: TopicMessage) => {
        const message = parseMessage(data);
        if (message) {
            this.screen.receiveRemote(userId, message);
        }
    };
}

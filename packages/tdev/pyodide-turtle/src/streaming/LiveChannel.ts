import type { LiveLimits, LiveMessage, LivePublication } from '@tdev-api/IoEventTypes';
import type Activity from '@tdev-models/Activity';
import type { SocketDataStore } from '@tdev-stores/SocketDataStore';
import { action, compareStructural, computed, observable, observableRef, reaction, runInAction } from 'mobx';

/**
 * Takes part in the live channel of an activity: always as member, and while the screen of this page is open
 * also as host.
 * Joins both again after a reconnect.
 */
export default class LiveChannel {
    private readonly activityId: string;
    private readonly socketStore: SocketDataStore;
    /** Set by the api when joining as member, unset while disconnected. */
    @observableRef accessor limits: LiveLimits | undefined = undefined;
    /** Whether this page shows what others send, also while it is being joined (again). */
    @observable accessor isScreenOpen = false;
    @observable accessor hasScreenFailed = false;
    /** The open screens that receive what this page sends: all but its own. */
    @observable accessor otherScreens = 0;
    /** Answers to earlier attempts are ignored. */
    private latestJoin = 0;
    private latestScreenJoin = 0;
    private readonly disposers: (() => void)[];

    constructor(activity: Activity, socketStore: SocketDataStore, onMessage: (message: LiveMessage) => void) {
        this.activityId = activity.id;
        this.socketStore = socketStore;
        this.disposers = [
            socketStore.listenLive(activity.id, { onMessage, onHosts: this.handleHosts }),
            reaction(
                // Losing access ends the roles, so join again when it changes. Joining twice has no effect.
                () => ({ socketId: socketStore.socketId, access: activity.access }),
                ({ socketId }) => (socketId ? void this.join() : this.handleDisconnect()),
                { equals: compareStructural, fireImmediately: true }
            )
        ];
    }

    @computed
    get isJoined(): boolean {
        return !!this.limits;
    }

    @action
    openScreen() {
        this.isScreenOpen = true;
        this.hasScreenFailed = false;
        void this.joinScreen();
    }

    @action
    closeScreen() {
        this.latestScreenJoin += 1;
        this.isScreenOpen = false;
        this.socketStore.leaveLive({ activityId: this.activityId, as: 'host' });
    }

    send(publication: Omit<LivePublication, 'activityId'>) {
        return this.socketStore.sendLive({ ...publication, activityId: this.activityId });
    }

    dispose() {
        this.disposers.forEach((dispose) => dispose());
        this.latestJoin += 1;
        if (this.isScreenOpen) {
            this.closeScreen();
        }
        this.socketStore.leaveLive({ activityId: this.activityId, as: 'member' });
    }

    private async join() {
        const attempt = ++this.latestJoin;
        // The screen first: then the answer to the member counts it already.
        if (this.isScreenOpen) {
            await this.joinScreen();
        }
        if (attempt !== this.latestJoin) {
            return;
        }
        const result = await this.socketStore.joinLive({ activityId: this.activityId, as: 'member' });
        if (attempt !== this.latestJoin) {
            return;
        }
        runInAction(() => {
            this.limits = result.ok ? result.limits : undefined;
            this.updateScreens(result.ok ? result.hosts : 0);
        });
    }

    private async joinScreen() {
        const attempt = ++this.latestScreenJoin;
        const result = await this.socketStore.joinLive({ activityId: this.activityId, as: 'host' });
        if (result.ok || attempt !== this.latestScreenJoin) {
            return;
        }
        runInAction(() => {
            this.closeScreen();
            this.hasScreenFailed = true;
        });
    }

    @action
    private handleDisconnect() {
        this.latestJoin += 1;
        this.latestScreenJoin += 1;
        this.limits = undefined;
        this.otherScreens = 0;
    }

    private readonly handleHosts = (count: number) => {
        // Nothing can be sent before joining as member, and the answer to that has the count.
        if (this.isJoined) {
            this.updateScreens(count);
        }
    };

    /** The api counts the own host too, but never sends it the messages of this page. */
    private readonly updateScreens = action((count: number) => {
        const ownScreens = this.isScreenOpen ? 1 : 0;
        this.otherScreens = Math.max(0, count - ownScreens);
    });
}

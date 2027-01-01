import { Access } from '@tdev-api/document';
import type { Actions, TopicMessage } from '@tdev-api/IoEventTypes';
import type Activity from '@tdev-models/Activity';
import type StudentGroup from '@tdev-models/StudentGroup';
import type { RootStore } from '@tdev-stores/rootStore';
import { action, compareStructural, computed, observable, reaction, runInAction } from 'mobx';
import type { TurtleFrame } from '../../protocol';
import { parseMessage } from '../streaming/parseMessage';
import StreamSender from '../streaming/StreamSender';
import type Screen from './Screen';

/**
 * A visit of a turtle activity: streams the own drawing to the shared screens of the page,
 * and shows what others stream if a teacher shares this screen.
 */
export default class Session {
    readonly screen: Screen;
    readonly activity: Activity;
    readonly sender: StreamSender;
    private readonly root: RootStore;
    /** Whether the own programs are streamed, from their next start on. */
    @observable accessor isStreaming = false;
    /** The student groups whose members may draw on this screen. */
    private readonly sharedGroupIds = observable.set<string>();
    /** Whether the API sends the drawings of the shared groups. */
    @observable accessor subscription: 'none' | 'pending' | 'active' | 'failed' = 'none';
    private latestSubscription = 0;
    private readonly disposers: (() => void)[];

    constructor(screen: Screen, activity: Activity, root: RootStore) {
        this.screen = screen;
        this.activity = activity;
        this.root = root;
        this.sender = new StreamSender((data) => root.socketStore.publish({ topic: screen.id, data }));
        this.disposers = [
            reaction(
                () => ({
                    socketId: root.socketStore.socketId,
                    groupIds: this.sharedGroups.map((group) => group.id)
                }),
                ({ groupIds }) => this.updateSubscription(groupIds),
                { equals: compareStructural }
            ),
            reaction(
                () => root.socketStore.actionRequest,
                (request) => request && this.handleAction(request)
            )
        ];
    }

    /** Admins see all groups, but only present in those they are a member of. */
    @computed
    get shareableGroups(): StudentGroup[] {
        const { userStore, studentGroupStore } = this.root;
        const userId = userStore.current?.id;
        return studentGroupStore.managedStudentGroups.filter(
            (group) => !!userId && group.userIds.has(userId)
        );
    }

    @computed
    get sharedGroups(): StudentGroup[] {
        return this.shareableGroups.filter((group) => this.sharedGroupIds.has(group.id));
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

    /** Sharing also gives the group access to the activity, so its members can open it. */
    @action
    toggleSharing(group: StudentGroup) {
        if (this.sharedGroupIds.delete(group.id)) {
            return;
        }
        this.sharedGroupIds.add(group.id);
        void this.grantAccess(group);
    }

    /** Removes what the own programs drew, here and on the shared screens. */
    clearOwn() {
        this.screen.wipeOwn();
        this.sender.clear();
    }

    /** Clears the page for everyone in the shared groups, also the screens of the students. */
    clearForAll() {
        this.clearDrawings();
        if (this.sharedGroups.length > 0) {
            this.screen.awaitRemoteClears();
            this.requestFromGroups({ type: 'turtle-clear', screenId: this.screen.id });
        }
    }

    /** Freezes this screen and stops the programs of everyone in the shared groups. */
    freeze() {
        this.screen.setFrozen(true);
        this.stopPrograms();
        this.requestFromGroups({ type: 'turtle-stop', screenId: this.screen.id });
    }

    unfreeze() {
        this.screen.setFrozen(false);
    }

    dispose() {
        this.disposers.forEach((dispose) => dispose());
        this.sender.stop();
        this.root.socketStore.unsubscribeTopic(this.screen.id);
        this.screen.removeRemoteDrawings();
    }

    private handleAction(request: Actions) {
        if (request.type === 'turtle-clear' && request.screenId === this.screen.id) {
            this.clearDrawings();
        }
        if (request.type === 'turtle-stop' && request.screenId === this.screen.id) {
            this.stopPrograms();
        }
    }

    /** Only managers set permissions. An access set before, e.g. None for an exam, is kept. */
    private async grantAccess(group: StudentGroup) {
        const { activity } = this;
        if (!activity.canManage) {
            return;
        }
        // the permissions may still be loading after the activity was opened
        await this.root.activityStore.loadPermissions(activity.id);
        const hasPermission = activity.setGroupPermissions.some(
            (permission) => permission.groupId === group.id
        );
        if (hasPermission) {
            return;
        }
        await this.root.permissionStore
            .createGroupPermission(activity.id, group, Access.RW_DocumentRoot)
            .catch((error) => console.warn('Error giving access to the turtle activity', group.id, error));
    }

    private requestFromGroups(request: Actions) {
        const groupIds = this.sharedGroups.map((group) => group.id);
        // Without a recipient, the API would send an admin's action to everybody.
        if (groupIds.length > 0) {
            void this.root.socketStore.requestAction(groupIds, [], request);
        }
    }

    private stopPrograms() {
        this.screen.store.stopEditorsOf(this.screen.id);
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
        const subscription = ++this.latestSubscription;
        if (groupIds.length === 0) {
            this.subscription = 'none';
            socketStore.unsubscribeTopic(this.screen.id);
            return;
        }
        this.subscription = 'pending';
        const isSubscribed = await socketStore.subscribeTopic(
            { topic: this.screen.id, groupIds },
            this.handleMessage
        );
        runInAction(() => {
            if (subscription === this.latestSubscription) {
                this.subscription = isSubscribed ? 'active' : 'failed';
            }
        });
    }

    private readonly handleMessage = ({ userId, data }: TopicMessage) => {
        const message = parseMessage(data);
        if (message) {
            this.screen.receiveRemote(userId, message);
        }
    };
}

import type { LiveMessage } from '@tdev-api/IoEventTypes';
import type Activity from '@tdev-models/Activity';
import { RWAccess } from '@tdev-models/helpers/accessPolicy';
import type { RootStore } from '@tdev-stores/rootStore';
import { computed, reaction } from 'mobx';
import type { TurtleFrame } from '../../protocol';
import LiveChannel from '../streaming/LiveChannel';
import type { ControlMessage } from '../streaming/messages';
import { parseMessage } from '../streaming/parseMessage';
import StreamSender from '../streaming/StreamSender';
import type Screen from './Screen';

/**
 * A visit of a turtle activity: shows the own drawing on the open screens of the activity,
 * and what others show while the screen of this page is open.
 */
export default class Session {
    readonly screen: Screen;
    readonly channel: LiveChannel;
    readonly sender: StreamSender;
    private readonly activity: Activity;
    private readonly root: RootStore;
    private readonly disposers: (() => void)[];

    constructor(screen: Screen, activity: Activity, root: RootStore) {
        this.screen = screen;
        this.activity = activity;
        this.root = root;
        this.channel = new LiveChannel(activity, root.socketStore, this.handleMessage);
        this.sender = new StreamSender(this.channel);
        this.disposers = [
            reaction(
                () => this.channel.otherScreens,
                (count, previousCount) => this.handleOtherScreens(count, previousCount)
            ),
            reaction(
                () => this.channel.isJoined,
                (isJoined) => this.handleConnection(isJoined)
            ),
            reaction(
                () => this.canShow,
                (canShow) => !canShow && this.sender.end()
            ),
            reaction(
                () => this.channel.isScreenOpen && !this.canOpenScreen,
                (isForbidden) => isForbidden && this.channel.closeScreen()
            ),
            // also closed by the channel, if it cannot join again after a reconnect
            reaction(
                () => this.channel.isScreenOpen,
                (isOpen) => !isOpen && this.handleScreenClosed()
            )
        ];
    }

    /** As the api decides: whoever has write access may show their drawing. */
    @computed
    get canShow(): boolean {
        return RWAccess.has(this.activity.access);
    }

    /** As the api decides: the owner, and teachers and admins with write access. */
    @computed
    get canOpenScreen(): boolean {
        const user = this.root.userStore.current;
        if (!user) {
            return false;
        }
        return user.id === this.activity.ownerId || (user.hasElevatedAccess && this.canShow);
    }

    handleFrame(frame: TurtleFrame) {
        this.sender.handleFrame(frame);
    }

    unfreeze() {
        this.screen.unfreeze(this.sender.recording.picture);
        this.sendToMembers({ type: 'resend' });
    }

    /** Removes the drawing of a person, or of everyone, from all screens, and ends their showing. */
    remove(userId?: string) {
        this.handleRemoval(userId);
        this.sendToMembers({ type: 'remove', userId });
    }

    /** Forgets the own program, e.g. when a teacher switches users. */
    clearOwn() {
        this.sender.end();
        this.sender.recording.clear();
    }

    dispose() {
        this.disposers.forEach((dispose) => dispose());
        this.sender.pause();
        this.channel.dispose();
        this.handleScreenClosed();
    }

    private handleOtherScreens(count: number, previousCount: number) {
        if (count === 0) {
            this.sender.pause();
        }
        if (count > previousCount) {
            this.sender.resync();
        }
    }

    /** Whoever still shows their drawing after a reconnect sends it again. The others may have ended meanwhile. */
    private handleConnection(isJoined: boolean) {
        if (isJoined) {
            this.screen.removeEndedDrawings();
        } else {
            this.screen.markRemoteDrawingsEnded();
        }
    }

    private handleScreenClosed() {
        this.screen.removeRemoteDrawings();
        if (this.screen.isFrozen) {
            this.screen.unfreeze(this.sender.recording.picture);
        }
    }

    private readonly handleMessage = ({ userId, data }: LiveMessage) => {
        const message = parseMessage(data);
        switch (message?.type) {
            case 'commands':
                if (this.channel.isScreenOpen && !this.screen.receiveRemote(userId, message)) {
                    this.sendToMembers({ type: 'resend' }, [userId]);
                }
                break;
            case 'end':
                this.screen.endRemoteDrawing(userId);
                break;
            case 'resend':
                if (this.canControl(userId)) {
                    this.sender.resync();
                }
                break;
            case 'remove':
                if (this.canControl(userId)) {
                    this.handleRemoval(message.userId);
                }
                break;
        }
    };

    /**
     * The api delivers messages of members only to open screens, but does not tell which role a message is
     * for: without this check, a student could send a crafted control message to the screen of a teacher.
     */
    private canControl(userId: string): boolean {
        if (!this.channel.isScreenOpen) {
            return true;
        }
        return userId === this.activity.ownerId || !!this.root.userStore.find(userId)?.hasElevatedAccess;
    }

    private handleRemoval(userId?: string) {
        if (!userId || userId === this.root.userStore.current?.id) {
            this.sender.end('removed');
        }
        if (userId) {
            this.screen.removeRemoteDrawing(userId);
            return;
        }
        if (this.channel.isScreenOpen) {
            this.sender.recording.wipe();
            this.screen.wipe();
        }
    }

    private sendToMembers(data: ControlMessage, userIds?: string[]) {
        void this.channel.send({ to: 'members', userIds, data });
    }
}

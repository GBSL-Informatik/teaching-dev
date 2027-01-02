import type { LiveMessage } from '@tdev-api/IoEventTypes';
import type Activity from '@tdev-models/Activity';
import { RWAccess } from '@tdev-models/helpers/accessPolicy';
import type { RootStore } from '@tdev-stores/rootStore';
import { computed, reaction } from 'mobx';
import type { TurtleFrame } from '../../protocol';
import LiveChannel from '../streaming/LiveChannel';
import type { ControlMessage, StreamMessage } from '../streaming/messages';
import { parseControlMessage, parseStreamMessage } from '../streaming/parseMessage';
import StreamSender from '../streaming/StreamSender';
import type Screen from './Screen';

/**
 * Whether the own drawing is on the screens of others, or why not. `ready`: it is not shown, but could be.
 * `no-other-screen`: only the screen of this page is open.
 */
export type ShowStatus =
    'read-only' | 'offline' | 'no-screen' | 'no-other-screen' | 'ready' | 'no-drawing' | 'visible';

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

    @computed
    get showStatus(): ShowStatus {
        const { isShowing } = this.sender;
        if (!isShowing && !this.canShow) {
            return 'read-only';
        }
        if (!this.channel.isJoined) {
            return 'offline';
        }
        if (this.channel.otherScreens === 0) {
            return this.channel.isScreenOpen ? 'no-other-screen' : 'no-screen';
        }
        if (!isShowing) {
            return 'ready';
        }
        return this.screen.hasDrawing ? 'visible' : 'no-drawing';
    }

    handleFrame(frame: TurtleFrame) {
        this.sender.handleFrame(frame);
    }

    unfreeze() {
        this.screen.unfreeze(this.sender.recording.snapshot);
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
            this.screen.remoteDrawings.removeEnded();
            this.sender.sendMissedEnd();
        } else {
            this.screen.remoteDrawings.markAllEnded();
        }
    }

    private handleScreenClosed() {
        this.screen.remoteDrawings.clear();
        if (this.screen.isFrozen) {
            this.screen.unfreeze(this.sender.recording.snapshot);
        }
    }

    private readonly handleMessage = ({ to, userId, data }: LiveMessage) => {
        if (to === 'hosts') {
            this.handleStreamMessage(userId, parseStreamMessage(data));
        } else {
            this.handleControlMessage(parseControlMessage(data));
        }
    };

    private handleStreamMessage(userId: string, message: StreamMessage | undefined) {
        switch (message?.type) {
            case 'commands':
                if (this.channel.isScreenOpen && !this.screen.remoteDrawings.receive(userId, message)) {
                    this.sendToMembers({ type: 'resend' }, [userId]);
                }
                break;
            case 'end':
                this.screen.remoteDrawings.end(userId);
                break;
        }
    }

    private handleControlMessage(message: ControlMessage | undefined) {
        switch (message?.type) {
            case 'resend':
                this.sender.resync();
                break;
            case 'remove':
                this.handleRemoval(message.userId);
                break;
        }
    }

    private handleRemoval(userId?: string) {
        if (!userId || userId === this.root.userStore.current?.id) {
            this.sender.end('removed');
        }
        if (userId) {
            this.screen.remoteDrawings.remove(userId);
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

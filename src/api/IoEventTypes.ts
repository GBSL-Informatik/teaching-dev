import { Activity } from '../api/activity';
import { Document, DocumentType } from '../api/document';
import { GroupPermission, Permissions, UserPermission } from '../api/permission';
import { User } from '../api/user';
import { StudentGroup } from './studentGroup';

export enum IoEvent {
    NEW_RECORD = 'NEW_RECORD',
    CHANGED_RECORD = 'CHANGED_RECORD',
    CHANGED_DOCUMENT = 'CHANGED_DOCUMENT',
    DELETED_RECORD = 'DELETED_RECORD',
    CONNECTED_CLIENTS = 'CONNECTED_CLIENTS',
    ACTION = 'ACTION',
    TOPIC_MESSAGE = 'TOPIC_MESSAGE'
}

export enum RecordType {
    Document = 'Document',
    User = 'User',
    UserPermission = 'UserPermission',
    GroupPermission = 'GroupPermission',
    DocumentRoot = 'DocumentRoot',
    StudentGroup = 'StudentGroup',
    Activity = 'Activity'
}

/**
 * Packages add their record types by augmenting this interface and handle them
 * with `socketStore.registerRecordHandler`.
 */
export interface TypeRecordMap {
    [RecordType.Document]: Document<DocumentType>;
    [RecordType.User]: User;
    [RecordType.UserPermission]: UserPermission;
    [RecordType.GroupPermission]: GroupPermission;
    /** The root with its permissions, without documents. */
    [RecordType.DocumentRoot]: Permissions;
    [RecordType.StudentGroup]: StudentGroup;
    [RecordType.Activity]: Activity;
}

export type AnyRecordType = keyof TypeRecordMap;

export interface NewRecord<T extends AnyRecordType> {
    type: T;
    record: TypeRecordMap[T];
}

export interface ChangedRecord<T extends AnyRecordType> {
    type: T;
    record: TypeRecordMap[T];
}

export interface ChangedDocument<T = any> {
    id: string;
    data: Record<string, any>;
    updatedAt: Date;
    meta?: T;
}

export interface StreamedDynamicDocument<T = any> extends Omit<ChangedDocument<T>, 'updatedAt'> {
    roomId: string;
}

export interface ConnectedClients {
    rooms: [string, number][];
    type: 'full' | 'update';
}

export interface DeletedRecord {
    type: AnyRecordType;
    id: string;
}

interface NotificationBase {
    to: string | string[];
    toSelf?: true | boolean;
}

interface NotificationNewRecord extends NotificationBase {
    event: IoEvent.NEW_RECORD;
    message: NewRecord<AnyRecordType>;
}

interface NotificationChangedRecord extends NotificationBase {
    event: IoEvent.CHANGED_RECORD;
    message: ChangedRecord<AnyRecordType>;
}

interface NotificationDeletedRecord extends NotificationBase {
    event: IoEvent.DELETED_RECORD;
    message: DeletedRecord;
}
interface NotificationChangedDocument extends NotificationBase {
    event: IoEvent.CHANGED_DOCUMENT;
    message: ChangedDocument;
}

export type Notification =
    | NotificationNewRecord
    | NotificationChangedRecord
    | NotificationDeletedRecord
    | NotificationChangedDocument;

/**
 * Packages add their actions by augmenting this interface and react to `socketStore.actionRequest`.
 * The server only delegates an action and never checks its content.
 */
export interface ActionMap {
    ['nav-reload']: { type: 'nav-reload' };
    ['nav-target']: { type: 'nav-target'; target: string };
}

export type Actions = ActionMap[keyof ActionMap];

export interface Action<T = Actions> {
    action: T;
    roomIds: string[];
    userIds: string[];
}

export interface TopicSubscription {
    topic: string;
    /** The student groups whose members may publish to the subscriber. */
    groupIds: string[];
}

export interface TopicPublication {
    topic: string;
    data: unknown;
}

export interface TopicMessage extends TopicPublication {
    /** The sender, set by the server. */
    userId: string;
}

/**
 * client side initiated events
 */

export enum IoClientEvent {
    JOIN_ROOM = 'JOIN_ROOM',
    LEAVE_ROOM = 'LEAVE_ROOM',
    STREAM_UPDATE = 'STREAM_UPDATE',
    ACTION = 'ACTION',
    SUBSCRIBE_TOPIC = 'SUBSCRIBE_TOPIC',
    UNSUBSCRIBE_TOPIC = 'UNSUBSCRIBE_TOPIC',
    PUBLISH = 'PUBLISH'
}

export type ServerToClientEvents = {
    [IoEvent.NEW_RECORD]: (message: NewRecord<AnyRecordType>) => void;
    [IoEvent.CHANGED_RECORD]: (message: ChangedRecord<AnyRecordType>) => void;
    [IoEvent.DELETED_RECORD]: (message: DeletedRecord) => void;
    [IoEvent.CHANGED_DOCUMENT]: (message: ChangedDocument) => void;
    [IoEvent.CONNECTED_CLIENTS]: (message: ConnectedClients) => void;
    [IoEvent.ACTION]: (message: Action['action']) => void;
    [IoEvent.TOPIC_MESSAGE]: (message: TopicMessage) => void;
};

export interface ClientToServerEvents {
    [IoClientEvent.JOIN_ROOM]: (roomId: string, callback: (joined: boolean) => void) => void;
    [IoClientEvent.LEAVE_ROOM]: (roomId: string, callback: (left: boolean) => void) => void;
    [IoClientEvent.ACTION]: (action: Action, callback: (ok: boolean) => void) => void;
    [IoClientEvent.STREAM_UPDATE]: (payload: StreamedDynamicDocument) => void;
    [IoClientEvent.SUBSCRIBE_TOPIC]: (
        subscription: TopicSubscription,
        callback: (subscribed: boolean) => void
    ) => void;
    [IoClientEvent.UNSUBSCRIBE_TOPIC]: (topic: string) => void;
    [IoClientEvent.PUBLISH]: (publication: TopicPublication, callback: (receivers: number) => void) => void;
}

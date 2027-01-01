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
    LIVE_MESSAGE = 'LIVE_MESSAGE',
    LIVE_SCREENS = 'LIVE_SCREENS'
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

interface ActionNavigationReload {
    type: 'nav-reload';
}
interface ActionNavigationTarget {
    type: 'nav-target';
    target: string;
}

// actions can be extended client side - the server only delegates the action, but the
// content of the action is never checked by the server
export type Actions = ActionNavigationReload | ActionNavigationTarget;

export interface Action<T = Actions> {
    action: T;
    roomIds: string[];
    userIds: string[];
}

/**
 * The live channel of an activity: members send to the open screens, and screens to the members.
 * The contract with the api: https://github.com/GBSL-Informatik/teaching-api/issues/90
 */
export type LiveRole = 'member' | 'screen';

export interface LiveParticipation {
    activityId: string;
    as: LiveRole;
}

export interface LiveLimits {
    messagesPerSecond: number;
    maxMessageBytes: number;
}

export type LiveJoinResult = { ok: true; screens: number; limits: LiveLimits } | { ok: false };

export interface LivePublication<T = unknown> {
    activityId: string;
    to: 'screens' | 'members';
    /** only with `to: 'members'`: reaches only these people */
    userIds?: string[];
    data: T;
}

export interface LiveSendResult {
    /** false if the message was rejected: not allowed, invalid, too large or too frequent */
    ok: boolean;
    /** number of sockets the message was sent to */
    receivers: number;
}

export interface LiveMessage<T = unknown> {
    activityId: string;
    /** the addressed role, as checked by the server */
    to: LivePublication['to'];
    /** the sender, set by the server */
    userId: string;
    data: T;
}

export interface LiveScreens {
    activityId: string;
    /** number of open screens (sockets), including the own one */
    count: number;
}

/**
 * client side initiated events
 */

export enum IoClientEvent {
    JOIN_ROOM = 'JOIN_ROOM',
    LEAVE_ROOM = 'LEAVE_ROOM',
    STREAM_UPDATE = 'STREAM_UPDATE',
    ACTION = 'ACTION',
    LIVE_JOIN = 'LIVE_JOIN',
    LIVE_LEAVE = 'LIVE_LEAVE',
    LIVE_SEND = 'LIVE_SEND'
}

export type ServerToClientEvents = {
    [IoEvent.NEW_RECORD]: (message: NewRecord<AnyRecordType>) => void;
    [IoEvent.CHANGED_RECORD]: (message: ChangedRecord<AnyRecordType>) => void;
    [IoEvent.DELETED_RECORD]: (message: DeletedRecord) => void;
    [IoEvent.CHANGED_DOCUMENT]: (message: ChangedDocument) => void;
    [IoEvent.CONNECTED_CLIENTS]: (message: ConnectedClients) => void;
    [IoEvent.ACTION]: (message: Action['action']) => void;
    [IoEvent.LIVE_MESSAGE]: (message: LiveMessage) => void;
    [IoEvent.LIVE_SCREENS]: (screens: LiveScreens) => void;
};

export interface ClientToServerEvents {
    [IoClientEvent.JOIN_ROOM]: (roomId: string, callback: (joined: boolean) => void) => void;
    [IoClientEvent.LEAVE_ROOM]: (roomId: string, callback: (left: boolean) => void) => void;
    [IoClientEvent.ACTION]: (action: Action, callback: (ok: boolean) => void) => void;
    [IoClientEvent.STREAM_UPDATE]: (payload: StreamedDynamicDocument) => void;
    [IoClientEvent.LIVE_JOIN]: (
        participation: LiveParticipation,
        callback: (result: LiveJoinResult) => void
    ) => void;
    [IoClientEvent.LIVE_LEAVE]: (participation: LiveParticipation) => void;
    [IoClientEvent.LIVE_SEND]: (
        publication: LivePublication,
        callback: (result: LiveSendResult) => void
    ) => void;
}

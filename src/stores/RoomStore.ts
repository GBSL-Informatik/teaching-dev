import {
    allOfList as apiAllOfList,
    create as apiCreate,
    destroy as apiDestroy,
    find as apiFind,
    update as apiUpdate,
    Room as RoomProps
} from '@tdev-api/room';
import Room from '@tdev-models/Room';
import { createRoomType, RoomType, RoomTypeConfig } from '@tdev-models/RoomType';
import iStore from '@tdev-stores/iStore';
import { RootStore } from '@tdev-stores/rootStore';
import axios from 'axios';
import { orderBy } from 'es-toolkit/array';
import { action, observable } from 'mobx';
import { computedFn } from 'mobx-utils';
import { v4 as uuidv4 } from 'uuid';
import { RegistrationOptions } from './utils/RegistrationOptions';

/**
 * Why a room is not in the store: the api does not distinguish "unknown" from "no access".
 */
export type RoomUnavailability = 'notFound' | 'deleted' | 'failed';

export class RoomStore extends iStore<`list-${string}`> {
    readonly root: RootStore;
    rooms = observable.map<string, Room>([], { deep: false });
    unavailable = observable.map<string, RoomUnavailability>();
    private roomTypes = new Map<string, RoomType>();

    constructor(root: RootStore) {
        super();
        this.root = root;
    }

    /**
     * Registering a type again replaces its previous config and warns,
     * unless `override` says it is replaced on purpose.
     */
    registerRoomType<M extends Room>(config: RoomTypeConfig<M>, options: RegistrationOptions = {}) {
        if (this.roomTypes.has(config.type) && !options.override) {
            console.warn(`Room type ${config.type} is already registered, replacing it`);
        }
        this.roomTypes.set(config.type, createRoomType(config));
    }

    roomType(type: string): RoomType | undefined {
        return this.roomTypes.get(type);
    }

    find(id: string): Room | undefined {
        return this.rooms.get(id);
    }

    roomsOfList = computedFn(
        function (this: RoomStore, listId: string): Room[] {
            const ofList = [...this.rooms.values()].filter((room) => room.listId === listId);
            return orderBy(ofList, ['name', 'createdAt'], ['asc', 'asc']);
        },
        { keepAlive: true }
    );

    /** Also removes the rooms of the list the user no longer has access to. */
    @action
    loadList(listId: string) {
        return this.withAbortController(`list-${listId}`, async (ct) => {
            const { data } = await apiAllOfList(listId, ct.signal);
            if (!data) {
                return;
            }
            this.replaceRoomsOfList(listId, data);
        }).catch((error) => console.warn('Error loading rooms', listId, error));
    }

    /** Loads the room with its content, e.g. when it is opened or after a reconnect. */
    @action
    load(id: string) {
        return this.withAbortController(`load-${id}`, async (ct) => {
            const { data } = await apiFind(id, ct.signal);
            if (!data) {
                return;
            }
            this.handleRecord(data).loadContent();
        }).catch(
            action((error) => {
                if (isNotFound(error)) {
                    this.handleUnavailable(id, 'notFound');
                    return;
                }
                // keep a loaded room, e.g. while the api restarts
                console.warn('Error loading room', id, error);
                if (!this.rooms.has(id)) {
                    this.unavailable.set(id, 'failed');
                }
            })
        );
    }

    @action
    create(listId: string, type: string, name: string) {
        const roomType = this.roomType(type);
        if (!roomType) {
            return Promise.reject(new Error(`Unknown room type ${type}`));
        }
        const props = { id: uuidv4(), listId, type, name, sharedAccess: roomType.sharedAccess };
        return this.withAbortController(`create-${props.id}`, async (ct) => {
            const { data } = await apiCreate(props, ct.signal);
            if (!data) {
                return;
            }
            return this.handleRecord(data.room);
        });
    }

    @action
    rename(room: Room, name: string) {
        return this.withAbortController(`save-${room.id}`, async (ct) => {
            const { data } = await apiUpdate(room.id, { name }, ct.signal);
            if (data) {
                this.handleRecord(data);
            }
        });
    }

    @action
    destroy(room: Room) {
        return this.withAbortController(`destroy-${room.id}`, async (ct) => {
            await apiDestroy(room.id, ct.signal);
            this.handleDeleted(room.id);
        }).catch((error) => console.warn('Error deleting room', room.id, error));
    }

    /** A new or changed room, from the api or a socket event. */
    @action
    handleRecord(props: RoomProps): Room {
        this.unavailable.delete(props.id);
        const current = this.rooms.get(props.id);
        if (current) {
            current.updateFromApi(props);
            return current;
        }
        const room = this.createModel(props);
        this.rooms.set(room.id, room);
        return room;
    }

    /** Deleted, or the user lost access to it. */
    @action
    handleDeleted(id: string) {
        this.handleUnavailable(id, 'deleted');
    }

    @action
    private handleUnavailable(id: string, reason: RoomUnavailability) {
        this.unavailable.set(id, reason);
        if (!this.rooms.has(id)) {
            return;
        }
        this.rooms.delete(id);
        this.root.documentRootStore.removeFromStore(id);
    }

    @action
    private replaceRoomsOfList(listId: string, rooms: RoomProps[]) {
        const ids = new Set(rooms.map((room) => room.id));
        const lost = this.roomsOfList(listId).filter((room) => !ids.has(room.id));
        lost.forEach((room) => this.handleDeleted(room.id));
        rooms.forEach((room) => this.handleRecord(room));
    }

    /** Rooms of an unknown type are still listed, as plain rooms. */
    private createModel(props: RoomProps): Room {
        const roomType = this.roomType(props.type);
        if (!roomType) {
            return new Room(props, this);
        }
        return roomType.createModel(props, this);
    }
}

const isNotFound = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 404;

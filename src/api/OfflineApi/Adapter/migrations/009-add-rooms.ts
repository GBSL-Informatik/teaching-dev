import type { Migration } from './types';

const migration: Migration = {
    version: 9,
    upgrade(db) {
        db.createObjectStore('rooms', { keyPath: 'id' });
    }
};

export default migration;

import type { Document as DocumentProps, Factory, TypeDataMapping } from '@tdev-api/document';
import { formatDateTime } from '@tdev-models/helpers/date';
import iDocument, { Source } from '@tdev-models/iDocument';
import type DocumentStore from '@tdev-stores/DocumentStore';
import { action, computed, observable } from 'mobx';

export const createModel: Factory<'turtle_page'> = (data, store) => {
    return new TurtlePage(data, store);
};

/** The entry of a user for a turtle page they have opened. */
class TurtlePage extends iDocument<'turtle_page'> {
    readonly pageId: string;
    @observable accessor name: string;

    constructor(props: DocumentProps<'turtle_page'>, store: DocumentStore) {
        super(props, store);
        this.pageId = props.data.pageId;
        this.name = props.data.name;
    }

    @computed
    get title(): string {
        return this.name || `Turtle-Seite vom ${formatDateTime(this.createdAt, true)}`;
    }

    get data(): TypeDataMapping['turtle_page'] {
        return { pageId: this.pageId, name: this.name };
    }

    @action
    setData(data: TypeDataMapping['turtle_page'], from: Source, updatedAt?: Date): void {
        this.name = data.name;
        if (from === Source.LOCAL) {
            this.save();
        }
        if (updatedAt) {
            this.updatedAt = new Date(updatedAt);
        }
    }

    /** An empty name restores the default title. */
    @action
    rename(name: string) {
        this.setData({ ...this.data, name: name.trim() }, Source.LOCAL);
        void this.saveNow();
    }
}

export default TurtlePage;

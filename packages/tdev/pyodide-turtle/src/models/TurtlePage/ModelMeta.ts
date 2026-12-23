import type { TypeDataMapping } from '@tdev-api/document';
import { TypeMeta } from '@tdev-models/DocumentRoot';

const DEFAULT_DATA = Object.freeze<TypeDataMapping['turtle_page']>({ pageId: '', name: '' });

export class ModelMeta extends TypeMeta<'turtle_page'> {
    readonly type = 'turtle_page';

    constructor() {
        super('turtle_page');
    }

    get defaultData(): TypeDataMapping['turtle_page'] {
        return DEFAULT_DATA;
    }
}

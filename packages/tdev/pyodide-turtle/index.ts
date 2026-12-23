import type TurtlePage from './src/models/TurtlePage';

export interface TurtlePageData {
    /** The id in the url of the page, also the document root id of its code. */
    pageId: string;
    /** Chosen by the user, empty for the default title. */
    name: string;
}

declare module '@tdev-api/document' {
    export interface TypeDataMapping {
        ['turtle_page']: TurtlePageData;
    }
    export interface TypeModelMapping {
        ['turtle_page']: TurtlePage;
    }
}

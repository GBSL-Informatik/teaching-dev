import TextMessage from './models/TextMessage';

export interface TextMessageData {
    text: string;
}

declare module '@tdev-api/document' {
    export interface TypeDataMapping {
        ['text_message']: TextMessageData;
    }
    export interface TypeModelMapping {
        ['text_message']: TextMessage;
    }
}

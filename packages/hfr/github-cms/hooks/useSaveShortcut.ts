import React from 'react';
import type File from '../models/File';
import { useCmsStore } from './useCmsStore';

export const isSaveShortcut = (event: KeyboardEvent) => {
    const isModifier = event.ctrlKey || event.metaKey;
    return isModifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's';
};

/**
 * Ctrl+S (Cmd+S on macOS) saves the file in the local cms, instead of saving the page in the browser.
 * On github, a save is a commit: it is only started with the button.
 */
export const useSaveShortcut = (file: File) => {
    const cmsStore = useCmsStore();
    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (!cmsStore.isLocal || !isSaveShortcut(event)) {
                return;
            }
            event.preventDefault();
            if (file.canSave) {
                file.save();
            }
        };
        // after the editors: the visual editor writes its pending changes to the file first
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [cmsStore, file]);
};

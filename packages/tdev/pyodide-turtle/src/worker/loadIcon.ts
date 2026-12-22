import { version } from '@mdi/js/package.json';

// The @mdi/svg release of the installed @mdi/js, so that icon names match those of :mdi[...] in Markdown.
const ICON_URL = `https://cdn.jsdelivr.net/npm/@mdi/svg@${version}/svg/`;
const PATH_DATA = /<path\b[^>]*\bd="([^"]+)"/;

/** Loaded icons by name, kept for later executions in this worker; null for names without an icon. */
const icons = new Map<string, string | null>();

/**
 * Returns the SVG path of an MDI icon such as `rocket-launch`, or null if there is no such icon.
 * The request blocks, which a worker may do, because Python's shape() is synchronous.
 */
export const loadIcon = (name: string): string | null => {
    const cached = icons.get(name);
    if (cached !== undefined) {
        return cached;
    }
    const path = requestIcon(name);
    icons.set(name, path);
    return path;
};

const requestIcon = (name: string): string | null => {
    const request = new XMLHttpRequest();
    request.open('GET', `${ICON_URL}${encodeURIComponent(name)}.svg`, false);
    try {
        request.send();
    } catch {
        throw new Error(`Could not load the icon mdi-${name}. Check the internet connection.`);
    }
    if (request.status === 404) {
        return null;
    }
    if (request.status !== 200) {
        throw new Error(`Could not load the icon mdi-${name} (HTTP ${request.status}).`);
    }
    const path = request.responseText.match(PATH_DATA)?.[1];
    if (!path) {
        throw new Error(`The icon mdi-${name} contains no path.`);
    }
    return path;
};

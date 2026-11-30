/**
 * Hosts the browser may use to reach the dev server. Loopback, and the domains of StackBlitz
 * WebContainers: their DNS is controlled by StackBlitz, so an attacker cannot rebind them to this machine.
 */
const DEFAULT_ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]', '.webcontainer-api.io', '.webcontainer.io'];

/**
 * The default hosts and those of the comma separated `envValue`, e.g. `192.168.1.5,.app.github.dev`.
 * An entry starting with a dot allows the domain and all of its subdomains.
 */
export const parseAllowedHosts = (envValue: string | undefined) => {
    const configured = (envValue ?? '')
        .split(',')
        .map((host) => host.trim().toLowerCase())
        .filter((host) => host.length > 0);
    return [...DEFAULT_ALLOWED_HOSTS, ...configured];
};

export const isAllowedHost = (hostname: string, allowedHosts: string[]) => {
    return allowedHosts.some((allowed) => {
        if (allowed.startsWith('.')) {
            return hostname === allowed.slice(1) || hostname.endsWith(allowed);
        }
        return hostname === allowed;
    });
};

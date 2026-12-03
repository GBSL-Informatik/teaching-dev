import type { NavbarItem } from '@docusaurus/theme-common';
import { PluginConfig, RouteConfig } from '@docusaurus/types';
import { DEFAULT_CMS_URL } from '@tdev/core/src/siteConfig/defaults';
import { SiteConfig } from '@tdev/siteConfig/siteConfig';
import type { Pluggable } from 'unified';

export interface GithubCmsOptions {
    pages: SiteConfig['pages'];
    remarkPlugins: Pluggable[];
    rehypePlugins: Pluggable[];
    beforeDefaultRemarkPlugins: Pluggable[];
}

export interface GithubCmsConfigOptions extends GithubCmsOptions {
    /**
     * Builds the cms only for `yarn start`, e.g. to edit the files of the site locally:
     * the production build stays without the cms, its links are hidden.
     */
    devOnly?: boolean;
}

/** the entries of the site config the cms adds, see `githubCmsConfig` */
export interface GithubCmsSiteConfig {
    /** the link to the cms: with `devOnly`, a link in the production build would be broken */
    navbarItems: NavbarItem[];
    plugins: PluginConfig[];
    dynamicRoutes: RouteConfig[];
    apiDocumentProviders: string[];
}

const CMS_NAVBAR_ITEM: NavbarItem = {
    to: DEFAULT_CMS_URL,
    label: 'CMS',
    position: 'left'
};

const githubCmsPlugin = (options: GithubCmsOptions): PluginConfig => {
    return [
        '@docusaurus/plugin-content-pages',
        {
            id: 'hfr-github-cms-pages',
            path: './packages/hfr/github-cms/pages',
            remarkPlugins: options.remarkPlugins,
            rehypePlugins: options.rehypePlugins,
            beforeDefaultRemarkPlugins: options.beforeDefaultRemarkPlugins,
            editUrl: `/`,
            ...options.pages
        }
    ];
};

/** the navbar link, plugin, route and stores of the cms, to spread into the entries of the site config */
export const githubCmsConfig = ({ devOnly, ...options }: GithubCmsConfigOptions): GithubCmsSiteConfig => {
    // `docusaurus start` sets NODE_ENV before the site config is loaded
    if (devOnly && process.env.NODE_ENV !== 'development') {
        return { navbarItems: [], plugins: [], dynamicRoutes: [], apiDocumentProviders: [] };
    }
    return {
        navbarItems: [CMS_NAVBAR_ITEM],
        plugins: [githubCmsPlugin(options)],
        dynamicRoutes: [{ path: DEFAULT_CMS_URL, component: '@hfr/github-cms/components' }],
        apiDocumentProviders: [require.resolve('@hfr/github-cms/register')]
    };
};

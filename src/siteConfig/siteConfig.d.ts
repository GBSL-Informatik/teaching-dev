import { FooterLinkItem, NavbarItem } from '@docusaurus/theme-common';
import type { PluginConfig, RouteConfig } from '@docusaurus/types';
import type { Pluggable } from 'unified';
import { ConfigTransformer } from './transformers';

import type { Options as BlogPluginOptions } from '@docusaurus/plugin-content-blog';
import type { Options as DocsPluginOptions } from '@docusaurus/plugin-content-docs';
import type { Options as PagesPluginOptions } from '@docusaurus/plugin-content-pages';
import type { DeepPartial } from 'utility-types';
export type ShowEditThisPage = 'always' | 'never' | 'loggedIn' | 'teachers' | 'admins';
export type EditThisPageOption = 'github' | 'github-dev' | 'cms';

export interface TdevConfig {
    taskStateOverview: {
        /** don't include teachers in the task state overview */
        hideTeachers?: boolean;
    };
    excalidraw: {
        disableImageMarkupEditor?: boolean;
        excalidoc?: boolean;
    };
    loggedOutOverlay: {
        // default: session
        persistChoiceTo?: 'session' | 'localStorage';
        disable?: boolean;
    };
    /**
     * database config for students - this is only relevant for offline mode (indexedDB or memory) and is ignored in online mode (api)
     */
    database: {
        preventImport?: boolean;
        preventExport?: boolean;
        preventDestroy?: boolean;
    };
}

export interface SiteConfig {
    /** The title of the site. */
    title?: string;

    /** The tagline of the site. */
    tagline?: string;

    /** The base URL of the site. */
    url?: string;

    /** The `/<baseUrl>/` pathname under which your site is served. For GitHub pages deployment, it is often `/<projectName>/.` */
    baseUrl?: string;

    /**
     * The directory which contains site specific code.
     * Aliases are resolved relative to this directory - ensure to modify tsconfig.json accordingly.
     * @default './website'
     */
    websiteDir?: string;

    /** Paths to CSS files to be included in the site. Loaded in order, after custom.scss. */
    siteStyles?: string[];

    /** The path to the favicon of the site (relative to /static). */
    favicon?: string;

    /** The path to the logo of the site (relative to /static). */
    logo?: string;

    /** The path to the social card image (relative to /static). */
    socialCard?: string;

    /** The default locale of the site. */
    defaultLocale?: string;

    /** The locales supported by the site. */
    locales?: string[];

    /** The behavior for broken links. */
    onBrokenLinks?: 'throw' | 'ignore' | 'log' | 'warn';
    onBrokenImages?: 'throw' | 'ignore' | 'log' | 'warn';

    /** The behavior for markdown broken links. */
    onBrokenMarkdownLinks?: 'throw' | 'ignore' | 'log' | 'warn';

    /** Items to show in the navbar. */
    navbarItems?: NavbarItem[];

    /** The document root ID for the "personal space overlay" file system. */
    personalSpaceDocRootId?: string;

    /**
     * wheter to show the "Edit this page" links on docs and blog pages.
     */
    showEditThisPage?: ShowEditThisPage;

    /**
     * Options for which edit links to show. Only relevant if `showEditThisPage` is not 'never'.
     * @default ['github', 'github-dev', 'cms']
     * @example To only show the GitHub edit link:
     * ```ts
     * showEditThisPageOptions: ['github']
     * ```
     */
    showEditThisPageOptions?: EditThisPageOption[];

    /**
     * the URL to the CMS to edit the page. Defaults to '/cms/', but can be
     * redirected to a different path or to the CMS of another website, e.g.
     * when this website does not install the `@hfr/github-cms` package.
     * @default '/cms/'
     * @example 'https://teaching-dev.gbsl.website/cms/'
     *
     * OrganizationName and ProjectName will be appended automatically.
     */
    editThisPageCmsUrl?: string;

    /**
     * whether the CMS edit link opens in a new tab.
     * When not set, links to another website open in a new tab and links
     * to this website in the same tab.
     */
    editThisPageCmsNewTab?: boolean;

    /**
     * the config of the blog plugin. It will be merged with the default options in docusaurus.config.ts
     * @example ignore the tdev docs (gallery etc.)
     * ```ts
     * blog: {
     *      exclude: ['tdev/**']
     * }
     * ```
     */
    blog?: Omit<BlogPluginOptions, 'id'> | false;

    /** The config of the docs plugin. It will be merged with the default options in docusaurus.config.ts
     * @example ignore the tdev blog posts
     * ```ts
     * docs: {
     *      exclude: ['tdev/**']
     * }
     * ```
     */
    docs?: Omit<DocsPluginOptions, 'id'> | false;

    /**
     * routes matching all urls below their path, e.g. `/cms/` for `/cms/<owner>/<name>`.
     * The path is relative to the `baseUrl`, like the `to` of a link.
     */
    dynamicRoutes?: RouteConfig[];

    /**
     * extend th default options of the pages plugin
     * @example add admonition types
     * ```ts
     * pages: {
     *     admonitionTypes: {
     *         keywords: ['aufgabe'],
     *         extendDefaults: true
     *      }
     * }
     * ```
     */
    pages?: Omit<PagesPluginOptions, 'id'>;

    /** Footer configuration */
    footer?: {
        /** The style of the footer. */
        style?: 'dark' | 'light';

        /** Links to show in the navbar. */
        links?: {
            /** The title of the link group. */
            title?: string;

            /** The items in the link group. */
            items?: FooterLinkItem[];
        }[];

        /** The copyright text to be displayed in the footer. */
        copyright?: string;
    };

    /** Prism theme configuration. */
    prism?: {
        /** The default (light) Prism theme to use. */
        theme?: PrismTheme;

        /** The dark Prism theme to be used. */
        darkTheme?: PrismTheme;

        /** Additional languages for code syntax hightlighting. */
        additionalLanguages?: string[]; //
    };
    tdevConfig?: Partial<TdevConfig>;

    /** Overrides for the theme config (see https://docusaurus.io/docs/api/themes/configuration). */
    themeConfig?: Preset.ThemeConfig;

    /** additional themes you want to include */
    themes?: PluginConfig[];

    /** List of plugins to be loaded before the default remark plugins. */
    beforeDefaultRemarkPlugins?: Pluggable[];

    /** List of remark plugins to be loaded. */
    remarkPlugins?: Pluggable[];

    /** List of rehype plugins to be loaded. */
    rehypePlugins?: Pluggable[];

    /** docusaurus markdown config */
    markdown?: DeepPartial<MarkdownConfig>;

    /** List of Docusaurus plugins to be loaded. */
    plugins?: PluginConfig[];

    /**
     * An array of scripts to load. The values can be either strings or plain objects of attribute-value maps.
     * The `<script>` tags will be inserted in the HTML `<head>`.
     */
    scripts?: (
        | string
        | {
              [key: string]: string | boolean | undefined;
              src: string;
          }
    )[];

    /** GitHub coordinates for your project. */
    gitHub?: {
        /** The name of the GitHub user / organization. */
        orgName?: string;

        /** The name of the GitHub project. */
        projectName?: string;
    };

    /**
     * An array of custom document providers. Through this providers, the
     * DocumentStore can initialize additional document types.
     * @example
     * ```ts
     * // siteConfig.ts
     * apiDocumentProviders: [
     *   require.resolve('@tdev/excalidoc/register')
     * ]
     * ```
     *
     * Note: the document providers are so called [clientModules](https://docusaurus.io/docs/advanced/client#client-modules) supported by Docusaurus.
     * The included module should register itself to the affected store(s) on import.
     * e.g.
     * ```ts
     * // register.ts
     * import { rootStore } from '@tdev-stores/rootStore';
     * import { createModel } from './model';
     * const register = () => {
     *   rootStore.documentStore.registerDocumentType({
     *     type: 'text_message',
     *     factory: createModel,
     *     createOnNewRecord: true
     *   });
     * };
     * register();
     * ```
     */
    apiDocumentProviders?: string[];

    /** Transformer functions for the Docusaurus config object. */
    transformers?: ConfigTransformer;
}

export type SiteConfigProvider = () => SiteConfig;

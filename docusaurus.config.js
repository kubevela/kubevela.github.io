const { fromGitHub } = require('./scripts/announcement');
const {
  loadAddonCatalog,
  menuGroups,
  STATIC_DIR: ADDON_STATIC_DIR,
  SKIP: ADDON_CATALOG_SKIPPED,
} = require('./scripts/addon-catalog');

// Copy release-notes/ and upgrade-guides/ into every docs version before any plugin
// loads. See scripts/sync-release-pages.js.
const {syncReleasePages, releasePagesPlugin} = require('./scripts/sync-release-pages.js');
const { loadDefinitionReference, referenceGuides, MOVED: REFERENCE_MOVED } = require('./scripts/definition-reference');
const {SECTIONS} = require('./sidebars-releases.js');
const {sectionItem} = require('./section-icons.js');
syncReleasePages();
// /docs/release-notes/..., /docs/upgrade-guides/...: the latest version's copies.
const RELEASE_DOCS_PATH = new RegExp(`^/docs/(${SECTIONS.map((s) => s.dir).join('|')})/`);

// Pages that moved from the next docs into a section of their own (written by the split tooling). Each new URL
// redirects from its old /docs/next/ one; released versions keep their own copies, so they need none. A page moved
// into a versioned section lands in that section's next version.
const VERSIONED_SECTIONS = ['workflow', 'velaux', 'prism', 'cluster-gateway', 'terraform', 'cluster-infrastructure'];
const MOVED_FROM = Object.fromEntries(
  Object.values(require('./moved-docs.json')).map(({section, to, from_url}) => [
    `/${section}/${VERSIONED_SECTIONS.includes(section) ? 'next/' : ''}${to.replace(/(\/index)?\.mdx?$/, '')}`,
    from_url,
  ]),
);
// Pages moved within a section: {old URL: new URL}. A moved page redirects from its old URL and from the core URL the
// old one was moved from, if any.
const SECTION_REDIRECTS = require('./section-redirects.json');
// Each generated reference index, by section, from the hand-written page it replaced (see REFERENCE_MOVED).
const REFERENCE_FROM = Object.fromEntries(
  Object.entries(REFERENCE_MOVED).map(([section, pages]) => [
    section,
    Object.fromEntries(Object.entries(pages).map(([from, to]) => [to, from])),
  ]),
);
const REFERENCE_PATH = /^(\/(docs|workflow)(?:\/(?:next|v?[\d.]+))?)\/(reference\/(?:definitions\/\w+|providers))$/;

function redirectsTo(existingPath) {
  const ref = REFERENCE_PATH.exec(existingPath);
  const replaced = ref && REFERENCE_FROM[ref[2]][ref[3]];
  if (replaced) {
    return [`${ref[1]}/${replaced}`];
  }
  const from = [MOVED_FROM[existingPath]];
  for (const [oldPath, newPath] of Object.entries(SECTION_REDIRECTS)) {
    if (newPath === existingPath) from.push(oldPath, MOVED_FROM[oldPath]);
  }
  const found = from.filter(Boolean);
  return found.length ? found : undefined;
}

/** @type {import('@docusaurus/types').DocusaurusConfig} */
const config = {
  title: 'KubeVela',
  tagline: 'Platform Engineering. Simplified.',
  url: 'https://kubevela.io',
  baseUrl: '/',
  trailingSlash: true,
  onBrokenLinks: 'throw',
  favicon: 'img/favicons/favicon.ico',
  organizationName: 'kubevela', // Usually your GitHub org/user name.
  projectName: 'kubevela.io', // Usually your repo name.
  i18n: {
    defaultLocale: 'en',
    locales: ['en'], // Temporarily disabled Chinese locale during Docusaurus upgrade
    localeConfigs: {
      en: {
        label: 'English',
      },
      // zh: {
      //   label: '简体中文',
      // },
    },
  },
  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },
  themes: ['@docusaurus/theme-mermaid'],
  themeConfig: {
    // Opening a sidebar category closes its siblings, so one addon, version or section is open at a time.
    docs: {sidebar: {autoCollapseCategories: true}},
    // The card shown when a page is shared on Slack, social sites and the like.
    image: 'img/social-card.png',
    algolia: {
      appId: 'PXMFHFWUGZ',
      apiKey: '2d1f4924c15d2cc0947820c01e65521f',
      indexName: 'kubevela',
      contextualSearch: false,
    },
    navbar: {
      title: 'KubeVela',
      logo: {
        alt: 'KubeVela',
        src: 'img/logo.svg',
        srcDark: 'img/logoDark.svg',
      },
      items: [
        {
          type: 'docsVersionDropdown',
          position: 'right',
          // KubeVela's versions only; hidden on the unversioned sections (custom.scss).
          className: 'kv-version',
        },
        // Each versioned product's own versions, shown only in its section (custom.scss).
        ...['workflow', 'velaux', 'prism', 'cluster-gateway', 'terraform'].map((id) => ({
          type: 'docsVersionDropdown',
          docsPluginId: id,
          position: 'right',
          className: `${id}-version-dropdown`,
        })),
        {
          type: 'dropdown',
          label: 'Documentation',
          position: 'left',
          items: [
            {type: 'custom-product', docsPluginId: 'default', to: 'docs/', activeBaseRegex: '^(/zh)?/docs', html: sectionItem('default', 'KubeVela')},
            {type: 'custom-product', addonCatalog: true, to: 'addons/getting-started/introduction', activeBaseRegex: '^(/zh)?/addons', html: sectionItem('addons', 'KubeVela Addons')},
            {type: 'custom-product', docsPluginId: 'velaux', to: 'velaux/getting-started/introduction', activeBaseRegex: '^(/zh)?/velaux', html: sectionItem('velaux', 'VelaUX')},
            {type: 'custom-product', docsPluginId: 'workflow', to: 'workflow/getting-started/introduction', activeBaseRegex: '^(/zh)?/workflow', html: sectionItem('workflow', 'Vela Workflow')},
            {type: 'custom-product', docsPluginId: 'cluster-gateway', to: 'cluster-gateway/getting-started/introduction', activeBaseRegex: '^(/zh)?/cluster-gateway', html: sectionItem('cluster-gateway', 'Cluster Gateway')},
            {type: 'custom-product', docsPluginId: 'cluster-infrastructure', to: 'cluster-infrastructure/next/overview/introduction', activeBaseRegex: '^(/zh)?/cluster-infrastructure', html: sectionItem('cluster-infrastructure', 'Cluster Infrastructure')},
            {type: 'custom-product', docsPluginId: 'prism', to: 'prism/getting-started/introduction', activeBaseRegex: '^(/zh)?/prism', html: sectionItem('prism', 'Prism')},
            {type: 'custom-product', docsPluginId: 'terraform', to: 'terraform/getting-started/introduction', activeBaseRegex: '^(/zh)?/terraform', html: sectionItem('terraform', 'Terraform Controller')},
          ],
        },
        {
          to: 'blog',
          label: 'Blog',
          position: 'left',
        },
        {
          type: 'dropdown',
          label: 'Resources',
          position: 'left',
          items: [
            {
              to: 'videos/best-practice/jenkins',
              activeBasePath: 'videos',
              label: 'Videos',
            },
            {
              href: 'https://github.com/kubevela/samples',
              label: 'Examples',
            },
          ],
        },
        {
          href: 'https://github.com/kubevela/community',
          label: 'Community',
          position: 'left',
        },
        {
          type: 'localeDropdown',
          position: 'right',
        },
        // Search and Ask Devin sit together as one control.
        {
          type: 'search',
          position: 'right',
          className: 'kv-search',
        },
        {
          type: 'html',
          position: 'right',
          value: '<a href="https://deepwiki.com/kubevela/kubevela" target="_blank" rel="noopener noreferrer" class="navbar__link header-deepwiki-link" title="AI Search" aria-label="Ask Devin AI Search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L2 7L12 12L22 7L12 2Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 17L12 22L22 17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 12L12 17L22 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="7" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="17" r="1.5" fill="currentColor"/></svg><span>Ask Devin</span></a>',
        },
        {
          href: 'https://github.com/kubevela/kubevela',
          className: 'header-github-link',
          'aria-label': 'GitHub repository',
          position: 'right',
        },
        {
          href: 'https://cloud-native.slack.com/archives/C01BLQ3HTJA',
          className: 'header-slack-link',
          'aria-label': 'KubeVela on the CNCF Slack',
          position: 'right',
        },
        {
          href: 'https://www.linkedin.com/company/kubevela/',
          className: 'header-linkedin-link',
          'aria-label': 'KubeVela on LinkedIn',
          position: 'right',
        },
        {
          href: 'https://x.com/kubevela',
          className: 'header-x-link',
          'aria-label': 'KubeVela on X',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'light',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Getting Started',
              to: '/docs/quick-start',
            },
            {
              label: 'Tutorials',
              to: '/docs/tutorials/webservice',
            },
            {
              label: 'Core Concepts',
              to: '/docs/getting-started/core-concept',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'CNCF Slack ( #kubevela channel )',
              href: 'https://cloud-native.slack.com/archives/C01BLQ3HTJA',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/kubevela/kubevela',
            },
            {
              label: 'LinkedIn',
              href: 'https://www.linkedin.com/company/kubevela/',
            },
            {
              label: 'X',
              href: 'https://x.com/kubevela',
            },
            // The Chinese community's channels show on the Chinese site only.
            {
              html: '<span class="footer__link-item kv-zh-only">DingTalk (23310022)</span>',
            },
            {
                html: '<div class="wechat kv-zh-only"> <a class="wechat-label">Wechat Group(Scan code to request joining)</a> <a class="wechat-img" rel="noreferrer noopener" aria-label="Wechat Group"><img src="https://kubevela.io/images/barnett-wechat.jpg" alt="Broker wechat to add you into the user group."></a></div>',
            },
          ],
        },
        {
          title: 'More',
          items: [
            {
              label: 'Blog',
              to: 'blog',
            },
            {
              label: 'Videos',
              to: 'videos/best-practice/jenkins',
            },
          ],
        },
      ],
      copyright: `
        <br />
        <strong>© KubeVela Authors ${new Date().getFullYear()} | Documentation Distributed under <a href="https://creativecommons.org/licenses/by/4.0">CC-BY-4.0</a> </strong> 
        <br />
        <br />
        © ${new Date().getFullYear()} The Linux Foundation. All rights reserved. The Linux Foundation has registered trademarks and uses trademarks. For a list of trademarks of The Linux Foundation, please see our <a href="https://www.linuxfoundation.org/trademark-usage/"> Trademark Usage</a> page.
      `,
    },
    // Diagrams in the site's neutrals rather than mermaid's default colours.
    mermaid: {
      theme: { light: 'neutral', dark: 'dark' },
    },
    prism: {
      // GitHub's code colours on light, One Dark on dark, both on the site's
      // slate backgrounds.
      theme: require('prism-react-renderer').themes.github,
      darkTheme: require('prism-react-renderer').themes.oneDark,
      additionalLanguages: ['cue', 'powershell'],
    },
    zoom: {
      selector: '.markdown :not(em) > img',
      config: {
        background: {
          light: 'rgba(248, 250, 252, 0.97)',
          dark: 'rgba(11, 18, 32, 0.97)',
        },
      },
    },
  },
  headTags: [
    {
      tagName: 'link',
      attributes: {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/img/favicons/apple-touch-icon.png',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: '/img/favicons/favicon-32x32.png',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        sizes: '16x16',
        href: '/img/favicons/favicon-16x16.png',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/img/favicons/favicon.svg',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        href: '/img/favicons/favicon.png',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'manifest',
        href: '/img/favicons/site.webmanifest',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'mask-icon',
        color: '#ffffff',
        href: '/img/favicons/safari-pinned-tab.svg',
      },
    },
    {
      tagName: 'meta',
      attributes: {
        name: 'theme-color',
        content: '#ffffff',
      },
    },
    {
      tagName: 'meta',
      attributes: {
        name: 'msapplication-config',
        content: '/img/favicons/browserconfig.xml',
      },
    },
  ],
  presets: [
    [
      '@docusaurus/preset-classic',
      {
        sitemap: {
          changefreq: 'weekly',
          priority: 0.5,
          ignorePatterns: ['/tags/**'],
          filename: 'sitemap.xml',
        },
        docs: {
          sidebarPath: require.resolve('./sidebars.js'),
          editUrl: function ({locale, docPath}) {
            return `https://github.com/kubevela/kubevela.github.io/edit/main/docs/${docPath}`;
          },
          showLastUpdateAuthor: true,
          showLastUpdateTime: true,
          includeCurrentVersion: true,
          // Lines that still get patch releases; older ones keep the default unmaintained banner.
          versions: {
            'v1.11': {banner: 'none'},
          },
        },
        gtag: {
          trackingID: 'G-5GLR1Y52M7',
          anonymizeIP: false,
        },
        blog: {
          blogSidebarTitle: 'All posts',
          blogSidebarCount: 'ALL',
          showReadingTime: true,
          editUrl: 'https://github.com/kubevela/kubevela.github.io/tree/main/',
          onInlineAuthors: 'ignore',
        },
        theme: {
          customCss: require.resolve('./src/css/custom.scss'),
        },
      },
    ],
  ],
  plugins: [
    releasePagesPlugin,
    [
      '@docusaurus/plugin-content-docs',
      {
        id: 'videos',
        path: 'videos',
        routeBasePath: 'videos',
        include: ['**/*.md'],
        sidebarPath: require.resolve('./sidebar-videos.js'),
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // Workflow is versioned by the engine, kubevela/workflow, not by KubeVela. 0.8, the engine in KubeVela 1.12, is
        // served at /workflow/, as /docs/ serves 1.12; next is what lands on its main.
        id: 'workflow',
        path: 'workflow',
        routeBasePath: 'workflow',
        sidebarPath: require.resolve('./sidebar-workflow.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        lastVersion: '0.8',
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'Workflow Next', path: 'next'},
          '0.8': {label: 'Workflow 0.8'},
          // Still gets patch releases: KubeVela 1.11 runs on it.
          '0.7': {label: 'Workflow 0.7', banner: 'none'},
          '0.6': {label: 'Workflow 0.6'},
        },
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // VelaUX is versioned by its own releases, not by KubeVela's. 1.9 is the release the velaux addon installs;
        // next is the 1.12 line.
        id: 'velaux',
        path: 'velaux',
        routeBasePath: 'velaux',
        sidebarPath: require.resolve('./sidebar-velaux.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'VelaUX Next', path: 'next'},
          '1.9': {label: 'VelaUX 1.9'},
        },
        lastVersion: '1.9',
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // Terraform is versioned by terraform-controller's releases. 0.9 is the one KubeVela pins; next is what lands
        // on its master.
        id: 'terraform',
        path: 'terraform',
        routeBasePath: 'terraform',
        sidebarPath: require.resolve('./sidebar-terraform.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        lastVersion: '0.9',
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'Terraform Controller Next', path: 'next'},
          '0.9': {label: 'Terraform Controller 0.9'},
        },
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // The addon reference pages follow the catalog as it is now, not a KubeVela release, so they are not versioned.
        id: 'addons',
        path: 'addons',
        routeBasePath: 'addons',
        sidebarPath: require.resolve('./sidebar-addons.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // Cluster Gateway is versioned by its own releases; its multi-cluster use stays in the KubeVela docs. 1.10 is the
        // line KubeVela 1.12 pins, 1.9 the one KubeVela 1.10 and 1.11 pin; next is what lands on its master.
        id: 'cluster-gateway',
        path: 'cluster-gateway',
        routeBasePath: 'cluster-gateway',
        sidebarPath: require.resolve('./sidebar-cluster-gateway.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        lastVersion: '1.10',
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'Cluster Gateway Next', path: 'next'},
          '1.10': {label: 'Cluster Gateway 1.10'},
          // Still gets patch releases: KubeVela 1.11 runs on it.
          '1.9': {label: 'Cluster Gateway 1.9', banner: 'none'},
        },
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // Prism, KubeVela's aggregated API extensions, versioned by its own releases. 1.7 is the release the vela-prism
        // addon runs; next is what lands on its master.
        id: 'prism',
        path: 'prism',
        routeBasePath: 'prism',
        sidebarPath: require.resolve('./sidebar-prism.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        lastVersion: '1.7',
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'Prism Next', path: 'next'},
          '1.7': {label: 'Prism 1.7'},
        },
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        // Cluster Infrastructure, the SpokeCluster API and the clusters it connects. It ships with KubeVela but is in no
        // released version yet, so it has only its next version, at /cluster-infrastructure/next/. The first KubeVela
        // release that carries it adds a version here, as cluster-gateway does.
        id: 'cluster-infrastructure',
        path: 'cluster-infrastructure',
        routeBasePath: 'cluster-infrastructure',
        sidebarPath: require.resolve('./sidebar-cluster-infrastructure.js'),
        editUrl: 'https://github.com/kubevela/kubevela.github.io/edit/main/',
        showLastUpdateAuthor: true,
        showLastUpdateTime: true,
        versions: {
          // The banner reads "<site title> <label>", so the label carries the product name.
          current: {label: 'Cluster Infrastructure Next', path: 'next', banner: 'unreleased'},
        },
      },
    ],
    [
      '@docusaurus/plugin-client-redirects',
      {
        // Release Notes and Upgrade Guides used to be served at
        // /release-notes/... and /upgrade-guides/.... Send those URLs to the
        // copies in the latest docs version.
        createRedirects(existingPath) {
          if (RELEASE_DOCS_PATH.test(existingPath)) {
            return existingPath.slice('/docs'.length);
          }
          return redirectsTo(existingPath.replace(/\/$/, ''));
        },
      },
    ],
    'docusaurus-plugin-sass',
    require.resolve('docusaurus-plugin-image-zoom'),
    [
      'docusaurus-plugin-llms',
      {
        title: 'KubeVela',
        description:
          'KubeVela is a modern software delivery platform that makes deploying and operating applications across hybrid, multi-cloud environments easier, faster and more reliable.',
        // Write a markdown copy of every doc next to its HTML page so agents
        // can fetch <page-url>.md; llms.txt links point at these copies.
        generateMarkdownFiles: true,
        // Generate per-version output matching the site's routing: the latest
        // released version (served at /docs/) gets the root llms.txt, while
        // next and older versions get their own under /docs/<version>/.
        versions: 'auto',
      },
    ],
  ],
  // callTime shows the community call in the announcement bar in the reader's
  // own time zone; referenceAnchors follows an old reference anchor to its page.
  clientModules: [require.resolve('./src/clientModules/callTime.js'), require.resolve('./src/clientModules/konami.js'), require.resolve('./src/clientModules/referenceAnchors.js')],
};

// The announcement bar and the next community call are read from GitHub at
// build time; with nothing to announce the site has no bar. The generated
// addon catalog pages are fetched then too, before the docs load.
module.exports = async function createConfig() {
  // The language menu appears once the site has more than one language.
  if (config.i18n.locales.length < 2) {
    config.themeConfig.navbar.items = config.themeConfig.navbar.items.filter((i) => i.type !== 'localeDropdown');
  }
  const { announcementBar, nextCall } = await fromGitHub();
  if (announcementBar) {
    config.themeConfig.announcementBar = announcementBar;
  }
  config.customFields = { ...config.customFields, nextCall };
  loadDefinitionReference();
  // Where an old reference anchor that became a guide section goes (src/clientModules/referenceAnchors.js).
  config.customFields = { ...config.customFields, referenceGuides: referenceGuides() };
  const addons = loadAddonCatalog();
  // The catalog the phone menu lists under KubeVela Addons (src/theme/NavbarItem/ProductNavbarItem.jsx).
  config.customFields = {...config.customFields, addonMenu: menuGroups(addons)};
  config.staticDirectories = ['static', ADDON_STATIC_DIR];
  config.stylesheets = [...(config.stylesheets || []), '/addon-logos/sidebar.css'];
  // A build that skips the catalog on purpose (ADDON_CATALOG=skip) has links to addon pages with nowhere to go.
  if (ADDON_CATALOG_SKIPPED) {
    config.onBrokenLinks = 'warn';
  }
  return config;
};

// Sidebar for the Addons section (/addons). Its pages describe the addons in the catalog as they are now, so the
// section is not versioned.
const fs = require('fs');
const path = require('path');
const { readAddonCatalog, sidebarGroups } = require('./scripts/addon-catalog');

// addonItem lists an addon's pages in the version the catalog calls latest: its overview as the category's link,
// then parameters, its crates' API lines, definitions, guide and versions. Older versions' pages are reached from the version menu.
function addonItem(addon) {
  const dir = `catalog/${addon.name}`;
  const pages = addon.pages.filter((p) => p !== '');
  const definitions = pages.filter((p) => p.startsWith('definitions/')).map((p) => `${dir}/${p}`);
  const lines = pages.filter((p) => p.startsWith('api/')).map((p) => `${dir}/${p}`);
  const others = pages
    .filter((p) => !p.startsWith('definitions/') && !p.startsWith('api/') && p !== 'versions')
    .map((p) => `${dir}/${p}`);
  const guide = fs.existsSync(path.join(__dirname, 'addons', dir, 'guide.md')) ? [`${dir}/guide`] : [];
  return {
    type: 'category',
    label: addon.name,
    // Its logo, from the stylesheet scripts/addon-catalog.js writes, or a placeholder.
    className: `addon-sidebar-logo addon-sidebar-logo-${addon.name}`,
    link: { type: 'doc', id: `${dir}/index` },
    items: [
      // The addon's own page, also its name's link, so it isn't only reachable by clicking the name. A link, not a
      // doc item, because the page's sidebar_label would win over this label.
      { type: 'link', label: 'About', href: `/addons/${dir}/` },
      ...others,
      ...(lines.length ? [{ type: 'category', label: 'API lines', items: lines }] : []),
      ...(definitions.length ? [{ type: 'category', label: 'Definitions', items: definitions }] : []),
      ...guide,
      ...(pages.includes('versions') ? [`${dir}/versions`] : []),
    ],
  };
}

// catalog is the generated catalog: the verified addons by category, KubeVela's own first. Experimental addons are
// left out of the sidebar and found from the catalog page. Without the generated pages it is the catalog page alone.
function catalog() {
  return {
    type: 'category',
    label: 'Addon Catalog',
    collapsed: false,
    link: { type: 'doc', id: 'catalog' },
    items: sidebarGroups(readAddonCatalog()).map(([label, addons]) => ({
      type: 'category',
      label,
      collapsed: true,
      items: addons.map(addonItem),
    })),
  };
}

module.exports = {
  addons: [
    {
      type: 'category',
      label: 'Getting Started',
      collapsed: false,
      link: {type: 'doc', id: 'getting-started/introduction'},
      items: ['getting-started/install', 'getting-started/addon-as-component', 'getting-started/quick-start'],
    },
    // The catalog is what most readers come for, so it sits right under Getting Started.
    catalog(),
    {
      type: 'category',
      label: 'Guides',
      collapsed: true,
      // Managing addons is vela-core behaviour, so these guides stay in the KubeVela docs.
      items: [
        {type: 'link', label: 'Install and Manage Addons', href: '/docs/end-user/components/more'},
        {type: 'link', label: 'Air-gapped Installation', href: '/docs/platform-engineers/system-operation/offline-installation'},
        {type: 'link', label: 'Canary Rollout', href: '/docs/tutorials/helm-rollout'},
        {type: 'link', label: 'Observability', href: '/docs/platform-engineers/operations/observability'},
      ],
    },
    {
      type: 'category',
      label: 'Examples',
      collapsed: true,
      link: {type: 'doc', id: 'examples/overview'},
      items: [
        'examples/kustomize-from-git',
        'examples/expose-with-ingress-nginx',
        'examples/https-with-cert-manager',
        'examples/write-an-addon',
        'examples/host-an-addon-registry',
      ],
    },
    {
      type: 'category',
      label: 'Contributor Onboarding',
      collapsed: true,
      link: {type: 'doc', id: 'developer/overview'},
      // Writing an addon depends on the KubeVela version, so these guides are versioned in the KubeVela docs.
      items: [
        {type: 'link', label: 'Make Your Own Addon', href: '/docs/next/platform-engineers/addon/intro'},
        {type: 'link', label: 'Addon Application in CUE or YAML', href: '/docs/next/platform-engineers/addon/addon-cue'},
        {type: 'link', label: 'Addon Reference', href: '/docs/next/platform-engineers/addon/reference'},
        {type: 'link', label: 'Conditional Addons', href: '/docs/next/platform-engineers/addon/conditional-addons'},
        'developer/addon-docs',
        'developer/test-locally',
        {type: 'link', label: 'Build your Own Registry', href: '/docs/next/platform-engineers/addon/addon-registry'},
        'developer/contribute',
      ],
    },
    {
      type: 'category',
      label: 'Reference',
      collapsed: false,
      link: {type: 'generated-index', slug: '/reference', description: 'Which addon versions work with which KubeVela releases.'},
      items: [
        'reference/versions',
      ],
    },
  ],
};

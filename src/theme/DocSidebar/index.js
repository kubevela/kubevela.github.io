import React from 'react';
import DocSidebar from '@theme-original/DocSidebar';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

// Every docs sidebar but the Addons section's own ends with the Addon Catalog, so the addons are a click away from
// any product's docs. The section comes from the catalog at build time (docusaurus.config.js).
export default function DocSidebarWrapper(props) {
  const {addonSidebar} = useDocusaurusContext().siteConfig.customFields;
  const inAddons = /^(\/zh)?\/addons(\/|$)/.test(props.path);
  const sidebar = addonSidebar && !inAddons ? [...props.sidebar, addonSidebar] : props.sidebar;
  return <DocSidebar {...props} sidebar={sidebar} />;
}

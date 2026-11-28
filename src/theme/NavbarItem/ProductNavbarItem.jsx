import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {Collapsible, useHistorySelector} from '@docusaurus/theme-common';
import {
  useActiveDocContext,
  useDocsPreferredVersion,
  useVersions,
} from '@docusaurus/plugin-content-docs/client';
import DefaultNavbarItem from '@theme/NavbarItem/DefaultNavbarItem';
import NavbarNavLink from '@theme/NavbarItem/NavbarNavLink';
import {CollapseButton} from '@theme/NavbarItem/DropdownNavbarItem/Mobile';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {useLocation} from '@docusaurus/router';
import {AccordionGroup, useAccordionItem} from '@site/src/components/MenuAccordion';

// A product in the Documentation menu. On a phone, a versioned product also lists its versions under a caret:
// the product links to its latest docs, a version to the page being read in that version, or that version's
// home; the addons list their catalog by category. Everywhere else it is a plain link.
export default function ProductNavbarItem({mobile, docsPluginId, addonCatalog, ...props}) {
  if (mobile && addonCatalog) {
    return <ProductWithCatalog {...props} />;
  }
  if (!mobile || !docsPluginId) {
    return <DefaultNavbarItem mobile={mobile} {...props} />;
  }
  return <ProductWithVersions docsPluginId={docsPluginId} {...props} />;
}

function ProductWithVersions({docsPluginId, onClick, className, isDropdownItem, ...props}) {
  const versions = useVersions(docsPluginId);
  const activeDocContext = useActiveDocContext(docsPluginId);
  const {savePreferredVersionName} = useDocsPreferredVersion(docsPluginId);
  const search = useHistorySelector((history) => history.location.search);
  const {collapsed, toggleCollapsed} = useAccordionItem(`product:${docsPluginId}`, false);
  const activeVersion = activeDocContext.activeVersion?.name;
  return (
    <li className={clsx('menu__list-item', {'menu__list-item--collapsed': collapsed})}>
      <div className="menu__list-item-collapsible">
        <NavbarNavLink className={clsx('menu__link', className)} onClick={onClick} {...props} />
        <CollapseButton
          collapsed={collapsed}
          onClick={(e) => {
            e.preventDefault();
            toggleCollapsed();
          }}
        />
      </div>
      <Collapsible lazy as="ul" className="menu__list kv-product-versions" collapsed={collapsed}>
        {versions.map((version) => {
          const doc =
            activeDocContext.alternateDocVersions[version.name] ??
            version.docs.find((d) => d.id === version.mainDocId);
          return (
            <li className="menu__list-item" key={version.name}>
              <Link
                className={clsx('menu__link', {'menu__link--active': version.name === activeVersion})}
                to={`${doc.path}${search}`}
                onClick={() => {
                  savePreferredVersionName(version.name);
                  onClick?.();
                }}>
                {version.label}
              </Link>
            </li>
          );
        })}
      </Collapsible>
    </li>
  );
}

// Expandable is a menu entry with a caret that opens its children. Given a label instead of a link, the label
// opens them too.
function Expandable({id, active, link, label, children}) {
  const {collapsed, toggleCollapsed} = useAccordionItem(id, active);
  return (
    <li className={clsx('menu__list-item', {'menu__list-item--collapsed': collapsed})}>
      <div className="menu__list-item-collapsible">
        {link ?? (
          <a
            className="menu__link"
            href="#"
            role="button"
            aria-expanded={!collapsed}
            onClick={(e) => {
              e.preventDefault();
              toggleCollapsed();
            }}
            onKeyDown={(e) => {
              if (e.key === ' ') {
                e.preventDefault();
                toggleCollapsed();
              }
            }}>
            {label}
          </a>
        )}
        <CollapseButton
          collapsed={collapsed}
          onClick={(e) => {
            e.preventDefault();
            toggleCollapsed();
          }}
        />
      </div>
      <Collapsible lazy as="ul" className="menu__list kv-product-versions" collapsed={collapsed}>
        {children}
      </Collapsible>
    </li>
  );
}

// ProductWithCatalog is KubeVela Addons with the catalog under it: the catalog page, then each category of
// verified addons, one open at a time, opening on the one being read.
function ProductWithCatalog({onClick, className, isDropdownItem, ...props}) {
  const groups = useDocusaurusContext().siteConfig.customFields.addonMenu ?? [];
  const {pathname} = useLocation();
  const reading = pathname.match(/\/addons\/catalog\/([^/]+)/)?.[1];
  const link = (to, label, active) => (
    <Link className={clsx('menu__link', {'menu__link--active': active})} to={to} onClick={() => onClick?.()}>
      {label}
    </Link>
  );
  return (
    <Expandable
      id="product:addons"
      active={pathname.includes('/addons/')}
      link={<NavbarNavLink className={clsx('menu__link', className)} onClick={onClick} {...props} />}>
      <li className="menu__list-item">{link('/addons/catalog/', 'Addon Catalog', !reading && pathname.endsWith('/addons/catalog/'))}</li>
      <AccordionGroup>
        {groups.map(({category, addons}) => (
          <Expandable
            key={category}
            id={`addons:${category}`}
            active={addons.includes(reading)}
            label={category}>
            {addons.map((name) => (
              <li className={`menu__list-item addon-sidebar-logo addon-sidebar-logo-${name}`} key={name}>
                {link(`/addons/catalog/${name}/`, name, name === reading)}
              </li>
            ))}
          </Expandable>
        ))}
      </AccordionGroup>
    </Expandable>
  );
}

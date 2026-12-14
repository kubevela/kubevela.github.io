import siteConfig from '@generated/docusaurus.config';

// The old hand-written reference pages put every definition on one page, linked as references#<name>; they redirect
// to the generated type index, which sends such an anchor on to the definition's own page, or, for a section that was
// guidance rather than reference, to the guide it moved to, where the version has that guide. Only an anchor the
// reader arrived with is sent on, and only when the index has no element of that id.
const INDEX = /^(.*\/)(reference\/definitions\/(?:component|trait|policy|workflowstep))\/$/;
const GUIDES = siteConfig.customFields.referenceGuides || [];

export function onRouteDidUpdate({location, previousLocation}) {
  if (previousLocation && previousLocation.pathname === location.pathname) return;
  const name = location.hash.slice(1);
  const m = location.pathname.match(INDEX);
  if (!m || !/^[a-z0-9-]+$/.test(name) || document.getElementById(name)) return;
  const [, base, index] = m;
  const guide = GUIDES.find((g) => g.index === index && Object.prototype.hasOwnProperty.call(g.anchors, name) && g.bases.includes(base));
  window.location.replace(guide ? `${base}${guide.page}/#${guide.anchors[name]}` : `${location.pathname}${name}/`);
}

// Builds a link to a new issue from .github/ISSUE_TEMPLATE/docs-problem.yml, or, for a page generated from the addon
// catalog, from kubevela/catalog's addon-docs.yml, since that is where its fixes land.
// Each query parameter is named after the form field id it fills.

export const ISSUE_REPO = 'kubevela/kubevela.github.io';
export const ISSUE_TEMPLATE = 'docs-problem.yml';
export const CATALOG_REPO = 'kubevela/catalog';
export const CATALOG_TEMPLATE = 'addon-docs.yml';

// An addon catalog page's permalink, under /zh too.
const CATALOG_PAGE = /^(\/zh)?\/addons\/catalog\/[^/]+/;

// GitHub rejects very long URLs, so the note is cut to keep the link under this length.
export const MAX_URL_LENGTH = 6000;
const TRUNCATED = ' [truncated]';

export function issueUrl({title, page, permalink, section, version, category, note}) {
  const catalog = CATALOG_PAGE.test(permalink ?? '');
  const repo = catalog ? CATALOG_REPO : ISSUE_REPO;
  const buildUrl = (fields) => {
    const query = Object.entries({template: catalog ? CATALOG_TEMPLATE : ISSUE_TEMPLATE, ...fields})
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    return `https://github.com/${repo}/issues/new?${query}`;
  };
  // The catalog's form has no section or version: the page names the addon.
  const fields = catalog
    ? {title: `Docs: ${category}: ${title}`, page, category}
    : {title: `Docs: ${category}: ${title}`, page, section, version, category};
  const text = (note || '').trim();
  if (!text) {
    return buildUrl(fields);
  }
  let url = buildUrl({...fields, note: text});
  if (url.length <= MAX_URL_LENGTH) {
    return url;
  }
  // Encoding grows multi-byte characters, so shrink until the encoded link fits.
  const chars = Array.from(text);
  let keep = chars.length;
  while (keep > 0) {
    keep = Math.floor(keep * 0.9);
    url = buildUrl({...fields, note: chars.slice(0, keep).join('') + TRUNCATED});
    if (url.length <= MAX_URL_LENGTH) {
      return url;
    }
  }
  return buildUrl(fields);
}

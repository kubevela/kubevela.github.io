// The old hand-written reference pages put every definition on one page, linked as references#<name>; they redirect
// to the generated type index, which sends such an anchor on to the definition's own page.
const INDEX = /\/reference\/definitions\/(component|trait|policy|workflowstep)\/$/;

export function onRouteDidUpdate({location}) {
  const name = location.hash.slice(1);
  if (INDEX.test(location.pathname) && /^[a-z0-9-]+$/.test(name)) {
    window.location.replace(`${location.pathname}${name}/`);
  }
}

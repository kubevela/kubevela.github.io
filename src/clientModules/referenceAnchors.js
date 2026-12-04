// The old hand-written reference pages put every definition on one page, linked as references#<name>; they redirect
// to the generated type index, which sends such an anchor on to the definition's own page. Only an anchor the reader
// arrived with is sent on, and only when the index has no element of that id.
const INDEX = /\/reference\/definitions\/(component|trait|policy|workflowstep)\/$/;

export function onRouteDidUpdate({location, previousLocation}) {
  if (previousLocation && previousLocation.pathname === location.pathname) return;
  const name = location.hash.slice(1);
  if (INDEX.test(location.pathname) && /^[a-z0-9-]+$/.test(name) && !document.getElementById(name)) {
    window.location.replace(`${location.pathname}${name}/`);
  }
}

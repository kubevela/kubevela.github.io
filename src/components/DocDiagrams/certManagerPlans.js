// Generated from vela addon plan --offline on the cert-manager addon, one run per combination; do not edit by hand.
const PLANS = {
  "vela/false": "Plan for cert-manager 3.0.0\n  Scenarios     none hold; not: argo, flux, namespace-issuers\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0\n  Definitions   none apply; left out: cert-manager-default-issuer",
  "vela/true": "Plan for cert-manager 3.0.0\n  Scenarios     namespace-issuers (A default issuer per namespace); not: argo, flux\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0, feature gates EnableApplicationScopedPolicies EnableGlobalPolicies (A default issuer per namespace)\n  Definitions   all apply",
  "flux/false": "Plan for cert-manager 3.0.0\n  Scenarios     flux (Installed with Flux); not: argo, namespace-issuers\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0\n  Dependencies  fluxcd >=4.0.0 (Installed with Flux)\n  Definitions   none apply; left out: cert-manager-default-issuer",
  "flux/true": "Plan for cert-manager 3.0.0\n  Scenarios     flux (Installed with Flux), namespace-issuers (A default issuer per namespace); not: argo\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0, feature gates EnableApplicationScopedPolicies EnableGlobalPolicies (A default issuer per namespace)\n  Dependencies  fluxcd >=4.0.0 (Installed with Flux)\n  Definitions   all apply",
  "argo/false": "Plan for cert-manager 3.0.0\n  Scenarios     argo (Installed with Argo CD); not: flux, namespace-issuers\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0\n  Dependencies  argocd >=1.0.0 (Installed with Argo CD)\n  Definitions   none apply; left out: cert-manager-default-issuer",
  "argo/true": "Plan for cert-manager 3.0.0\n  Scenarios     argo (Installed with Argo CD), namespace-issuers (A default issuer per namespace); not: flux\n  Requirements  vela >=1.12.0, kubernetes >=1.33.0, feature gates EnableApplicationScopedPolicies EnableGlobalPolicies (A default issuer per namespace)\n  Dependencies  argocd >=1.0.0 (Installed with Argo CD)\n  Definitions   all apply"
};

export default PLANS;

// Sidebar for the Cluster Infrastructure section (/cluster-infrastructure). The section covers the whole feature:
// the model (SpokeCluster, Cluster, planes, blueprints, rollouts), then the part that is available today
// (connecting clusters), then use cases, operations and reference.
const category = (label, slug, description, items) => ({
  type: 'category',
  label,
  collapsed: false,
  link: {type: 'generated-index', slug, description},
  items,
});

module.exports = {
  'cluster-infrastructure': [
    category('Overview', '/overview', 'What Cluster Infrastructure is, the problem it solves, how the model fits together, and what is available today.', [
      'overview/introduction',
      'overview/why',
      'overview/how-it-works',
      'overview/roadmap',
    ]),
    category('Concepts', '/concepts', 'The building blocks: clusters, the three ways to bring one in, team-owned planes, versioned blueprints, and fleet rollouts.', [
      'concepts/spokecluster',
      'concepts/modes',
      'concepts/cluster',
      'concepts/planes',
      'concepts/blueprints',
      'concepts/rollouts',
      'concepts/health-and-drift',
      'concepts/ownership',
      'concepts/definitions',
    ]),
    category('Connect Clusters', '/connect', 'Register existing clusters with the hub, with a kubeconfig or with short-lived cloud credentials, and see the whole fleet in one place.', [
      'connect/quick-start',
      'connect/architecture',
      'connect/kubeconfig',
      'connect/credential-providers',
      'connect/aws-eks',
      'connect/gitops',
    ]),
    category('Use Cases', '/use-cases', 'How a platform team uses Cluster Infrastructure day to day, from a fleet inventory to a staged platform upgrade.', [
      'use-cases/fleet-inventory',
      'use-cases/onboard-a-cluster',
      'use-cases/platform-upgrade',
      'use-cases/emergency-rollback',
      'use-cases/blue-green-kubernetes-upgrade',
      'use-cases/shared-network',
    ]),
    category('Operate', '/operate', 'Read cluster status, secure the hub, and fix a cluster that does not connect.', [
      'operate/monitoring-and-status',
      'operate/security',
      'operate/troubleshooting',
    ]),
    category('Reference', '/reference', 'The SpokeCluster API, the CLI, the chart values, and example manifests.', [
      'reference/spokecluster-api',
      'reference/cli',
      'reference/chart-values',
      'reference/examples',
    ]),
  ],
};

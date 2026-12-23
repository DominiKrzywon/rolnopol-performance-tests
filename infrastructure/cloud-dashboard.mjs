import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dashboard = JSON.parse(
  readFileSync('monitoring/dashboards/rolnopol.json', 'utf8')
    .replaceAll('local-prometheus', '${DS_PROMETHEUS}')
    .replaceAll('30 days', '14 days')
    .replaceAll('[30d]', '[14d]'),
);
dashboard.uid = 'rolnopol-cloud';
dashboard.title = 'Rolnopol · Cloud load and resources';
dashboard.links = [];
dashboard.__inputs = [
  {
    name: 'DS_PROMETHEUS',
    label: 'Grafana Cloud Metrics',
    type: 'datasource',
    pluginId: 'prometheus',
    pluginName: 'Prometheus',
  },
];

mkdirSync('results', { recursive: true });
writeFileSync(
  'results/rolnopol-cloud.json',
  JSON.stringify(dashboard, null, 2),
);

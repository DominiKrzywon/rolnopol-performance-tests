import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

function exportDashboard(source, uid, title) {
  const dashboard = JSON.parse(
    readFileSync('monitoring/dashboards/' + source + '.json', 'utf8')
      .replaceAll('local-prometheus', '${DS_PROMETHEUS}')
      .replaceAll('30 days', '14 days')
      .replaceAll('[30d]', '[14d]'),
  );

  dashboard.uid = uid;
  dashboard.title = title;
  dashboard.__inputs = [
    {
      name: 'DS_PROMETHEUS',
      label: 'Grafana Cloud Metrics',
      type: 'datasource',
      pluginId: 'prometheus',
      pluginName: 'Prometheus',
    },
  ];

  writeFileSync('results/' + uid + '.json', JSON.stringify(dashboard, null, 2));
}

mkdirSync('results', { recursive: true });
exportDashboard(
  'rolnopol',
  'rolnopol-cloud',
  'Rolnopol · Cloud load and resources',
);
exportDashboard(
  'pressure',
  'rolnopol-pressure-cloud',
  'Rolnopol · Cloud stress, spike and recovery',
);

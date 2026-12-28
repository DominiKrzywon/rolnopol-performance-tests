export function jsonSummary(filename: string, data: object) {
  // k6 includes account credentials returned by setup() in this field.
  const report = { ...data, setup_data: undefined };
  return { [`/results/${filename}.json`]: JSON.stringify(report, null, 2) };
}

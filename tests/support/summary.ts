export function jsonSummary(filename: string, data: unknown) {
  return { [`/results/${filename}.json`]: JSON.stringify(data, null, 2) };
}

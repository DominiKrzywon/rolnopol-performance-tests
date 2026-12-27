export function mixedSchedule(profile: string) {
  const match = /^(?:(full|10m|30m)-)?([abc])$/.exec(profile);
  if (!match) throw new Error('Invalid mixed profile');
  const cycles = { full: 6, '10m': 12, '30m': 36 }[match[1]] ?? 1;
  const period = 50;
  return { variant: match[2], cycles, period, seconds: cycles * period };
}

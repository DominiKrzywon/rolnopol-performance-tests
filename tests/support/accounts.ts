export function createAccount(index: number) {
  return {
    email: `perf${index + 1}@example.com`,
    password: 'LocalTest42!',
    displayedName: `Farmer${index + 1}`,
  };
}

import { post } from './api.ts';
import { checkRegistration } from './checks.ts';

export function registerAccounts(users: number) {
  return Array.from({ length: users }, (_, index) => {
    const credentials = {
      email: `perf${index + 1}@example.com`,
      password: 'LocalTest42!',
    };
    const response = post('register', {
      ...credentials,
      displayedName: `Farmer${index + 1}`,
    });
    if (!checkRegistration(response)) {
      throw new Error(
        `Registration failed for account ${index + 1} (HTTP ${response.status})`,
      );
    }
    return credentials;
  });
}

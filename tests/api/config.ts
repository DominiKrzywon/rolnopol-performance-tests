export const baseUrl = 'http://rolnopol:3000/api/v1';

export function bearerParams(token: string, operation: string) {
  return {
    headers: { Authorization: `Bearer ${token}` },
    tags: { operation },
    timeout: '5s',
  };
}

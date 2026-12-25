export const baseUrl = 'http://rolnopol:3000/api/v1';

export function writeParams(token: string, operation: string) {
  const params = bearerParams(token, operation);
  return {
    ...params,
    timeout: '30s',
    headers: { ...params.headers, 'Content-Type': 'application/json' },
  };
}

export function bearerParams(token: string, operation: string) {
  return {
    headers: { Authorization: `Bearer ${token}` },
    tags: { operation },
    timeout: '5s',
  };
}

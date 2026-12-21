import http from 'k6/http';

const base = 'http://rolnopol:3000/api/v1';

export function healthcheck() {
  return http.get(`${base}/healthcheck`, { timeout: '5s' });
}

export function post(operation: 'register' | 'login', payload: object) {
  return http.post(`${base}/${operation}`, JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
    tags: { operation },
    timeout: '5s',
  });
}

export function get(operation: 'profile' | 'offers', token: string) {
  const path = operation === 'profile' ? 'users/profile' : 'marketplace/offers';
  return http.get(`${base}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { operation },
    timeout: '5s',
  });
}

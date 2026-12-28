import http from 'k6/http';
import { baseUrl } from './config.ts';

export type Credentials = { email: string; password: string };

function post(operation: 'register' | 'login', payload: Credentials) {
  return http.post(`${baseUrl}/${operation}`, JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
    tags: { operation },
    timeout: '5s',
  });
}

export function registerUser(user: Credentials & { displayedName: string }) {
  return post('register', user);
}

export function loginUser({ email, password }: Credentials) {
  return post('login', { email, password });
}

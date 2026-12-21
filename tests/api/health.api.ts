import http from 'k6/http';
import { baseUrl } from './config.ts';

export function getHealth() {
  return http.get(`${baseUrl}/healthcheck`, { timeout: '5s' });
}

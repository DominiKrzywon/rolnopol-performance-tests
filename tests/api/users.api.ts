import http from 'k6/http';
import { baseUrl, bearerParams } from './config.ts';

export function getProfile(token: string) {
  return http.get(`${baseUrl}/users/profile`, bearerParams(token, 'profile'));
}

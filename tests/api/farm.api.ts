import http from 'k6/http';
import { baseUrl, bearerParams, writeParams } from './config.ts';

export function createField(token: string, name: string) {
  return http.post(
    `${baseUrl}/fields`,
    JSON.stringify({ name, area: 25 }),
    writeParams(token, 'createField'),
  );
}

export function getFields(token: string) {
  return http.get(`${baseUrl}/fields`, bearerParams(token, 'fields'));
}

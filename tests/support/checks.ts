import { check } from 'k6';
import type { Response } from 'k6/http';

function field(response: Response, path: string) {
  try {
    return response.json(path);
  } catch {
    return undefined;
  }
}

export function checkHealth(response: Response) {
  check(response, {
    'HTTP 200': (r) => r.status === 200,
    'application is healthy': (r) =>
      field(r, 'success') === true && field(r, 'data.status') === 'healthy',
  });
}

export function checkRegistration(response: Response) {
  return check(response, {
    'account created': (r) => r.status === 201 && field(r, 'success') === true,
  });
}

export function checkLogin(login: Response) {
  const value = field(login, 'data.token');
  check(login, {
    'login succeeded': (r) => r.status === 200 && field(r, 'success') === true,
    'session token issued': () => typeof value === 'string' && value.length > 0,
  });
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function checkProfile(profile: Response, email: string) {
  check(profile, {
    'profile loaded': (r) => r.status === 200 && field(r, 'success') === true,
    'profile belongs to this user': (r) => field(r, 'data.email') === email,
  });
}

export function checkOffers(offers: Response) {
  check(offers, {
    'marketplace loaded': (r) =>
      r.status === 200 && field(r, 'success') === true,
    'offer count matches list': (r) => {
      const list = field(r, 'data.offers');
      return Array.isArray(list) && list.length === field(r, 'data.total');
    },
  });
}

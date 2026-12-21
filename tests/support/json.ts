import type { Response } from 'k6/http';

// Missing or malformed JSON should fail the business check without aborting the iteration.
export function jsonField(response: Response, path: string) {
  try {
    return response.json(path);
  } catch {
    return undefined;
  }
}

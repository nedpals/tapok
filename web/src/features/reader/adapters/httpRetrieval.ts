import type { HttpValidators } from '@openajang/resolver';
import type {
  DiscoverResponse,
  FeedFetchOptions,
  FeedFetchResponse,
  InspectResponse,
  RefreshResponse
} from '@shared/contracts';
import type { RetrievalPort } from '../ports';

function normalizeBaseUrl(baseUrl?: string | null): string {
  if (!baseUrl) return '';
  return baseUrl.trim().replace(/\/+$/, '');
}

async function postJson<T>(
  url: string,
  body: unknown
): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string; error?: string };
      if (typeof payload.message === 'string') message = payload.message;
      else if (typeof payload.error === 'string') message = payload.error;
    } catch {
      // Ignore non-JSON error body.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      accept: 'application/json'
    }
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string; error?: string };
      if (typeof payload.message === 'string') message = payload.message;
      else if (typeof payload.error === 'string') message = payload.error;
    } catch {
      // Ignore non-JSON error body.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

/**
 * Production RetrievalPort adapter talking to Tapok's stateless Hono proxy
 * (/api/inspect, /api/refresh, /api/feed, /api/discover).
 */
export function createHttpRetrievalAdapter(
  getBaseUrl: () => string | null = () => null
): RetrievalPort {
  const endpoint = (path: string): string => `${normalizeBaseUrl(getBaseUrl())}${path}`;

  return {
    async inspect(url: string): Promise<InspectResponse> {
      try {
        return await postJson<InspectResponse>(endpoint('/api/inspect'), { url });
      } catch (error) {
        return {
          kind: 'unsupported',
          suppliedUrl: url,
          finalUrl: null,
          sourceHost: null,
          code: 'network_error',
          message: error instanceof Error ? error.message : 'Unable to reach Tapok proxy.'
        };
      }
    },

    async refresh(
      documentUrl: string,
      validators?: HttpValidators
    ): Promise<RefreshResponse> {
      try {
        return await postJson<RefreshResponse>(endpoint('/api/refresh'), {
          documentUrl,
          validators
        });
      } catch (error) {
        return {
          outcome: 'failed',
          status: null,
          reason: 'request-failed',
          message: error instanceof Error ? error.message : 'Unable to reach Tapok proxy.',
          provenance: {
            suppliedUrl: documentUrl,
            finalFetchedUrl: null,
            documentUrl: null,
            retrievedAt: new Date().toISOString(),
            sourceHost: null,
            redirectHistory: [],
            httpStatus: null,
            contentType: null,
            validators: validators ? { ...validators } : {},
            conditionalRequestSent: false
          }
        };
      }
    },

    async fetchFeed(
      url: string,
      validators?: HttpValidators,
      options?: FeedFetchOptions
    ): Promise<FeedFetchResponse> {
      try {
        return await postJson<FeedFetchResponse>(endpoint('/api/feed'), {
          url,
          validators,
          ...(options?.resolveEntries ? { resolveEntries: true } : {}),
          ...(options?.knownEntries ? { knownEntries: options.knownEntries } : {})
        });
      } catch (error) {
        return {
          outcome: 'failed',
          status: null,
          code: 'network_error',
          message: error instanceof Error ? error.message : 'Unable to reach Tapok proxy.',
          retrievedAt: new Date().toISOString()
        };
      }
    },

    async fetchDiscover(options?: { force?: boolean }): Promise<DiscoverResponse> {
      const suffix = options?.force ? '?refresh=1' : '';
      return getJson<DiscoverResponse>(`${endpoint('/api/discover')}${suffix}`);
    }
  };
}

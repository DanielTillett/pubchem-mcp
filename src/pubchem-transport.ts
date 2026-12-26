import axios, { type AxiosAdapter } from 'axios';

const MIN_INTERVAL_MS = 250;
const MAX_RETRY_WAIT_MS = 30_000;

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function retryDelay(value: unknown): number {
  const text = String(value ?? '').trim();
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const date = Date.parse(text);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 1000;
}

// One queue covers tool calls, resources, batch rows and follow-up requests.
export function pubchemTransport(send: AxiosAdapter): AxiosAdapter {
  let tail = Promise.resolve();
  let nextStart = 0;
  let pausedUntil = 0;
  let reason = '';

  function paused() {
    const seconds = Math.ceil((pausedUntil - Date.now()) / 1000);
    return new Error(`PubChem ${reason}. Retry in ${seconds} second${seconds === 1 ? '' : 's'}.`);
  }

  return config => {
    const request = tail.then(async () => {
      for (let attempt = 0; ; attempt++) {
        if (Date.now() < pausedUntil) throw paused();
        const delay = nextStart - Date.now();
        if (delay > 0) await wait(delay);
        if (config.signal?.aborted) throw new axios.CanceledError('Request cancelled');
        nextStart = Date.now() + MIN_INTERVAL_MS;
        try {
          return await send(config);
        } catch (error) {
          const response = axios.isAxiosError(error) && error.response;
          if (!response || ![429, 503].includes(response.status)) throw error;

          const headers = response.headers;
          const blocked = /blacklist|blocked/i.test(String(headers['x-throttling-control']));
          const delay = Math.max(MIN_INTERVAL_MS, retryDelay(headers['retry-after']));
          reason = blocked ? 'blocked this connection' : `returned HTTP ${response.status}`;
          pausedUntil = Date.now() + delay;
          if (blocked || attempt > 0 || delay > MAX_RETRY_WAIT_MS) throw paused();
          await wait(delay);
        }
      }
    });
    tail = request.then(() => {}, () => {});
    return request;
  };
}

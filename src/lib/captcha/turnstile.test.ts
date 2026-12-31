import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const fakeApi = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };

// jsdom does not load external scripts and fires the error event by itself, so
// the script is caught instead of being added to the page, and its events are
// sent by hand.
let addedScripts: HTMLScriptElement[];

// The loader keeps the pending load in a module variable: every test starts
// from a fresh module.
async function importLoader() {
  vi.resetModules();
  return (await import('./turnstile')).loadTurnstile;
}

beforeEach(() => {
  delete window.turnstile;
  addedScripts = [];
  vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
    addedScripts.push(node as HTMLScriptElement);
    return node;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete window.turnstile;
});

describe('loadTurnstile', () => {
  it('resolves with the API that is already on the page, without a script', async () => {
    window.turnstile = fakeApi;
    const loadTurnstile = await importLoader();

    await expect(loadTurnstile()).resolves.toBe(fakeApi);
    expect(addedScripts).toHaveLength(0);
  });

  it('adds the explicit-render script and resolves when it has loaded', async () => {
    const loadTurnstile = await importLoader();

    const loading = loadTurnstile();
    expect(addedScripts).toHaveLength(1);
    const [script] = addedScripts;
    expect(script.src).toBe(SCRIPT_SRC);
    expect(script.async).toBe(true);
    window.turnstile = fakeApi;
    script.dispatchEvent(new Event('load'));

    await expect(loading).resolves.toBe(fakeApi);
  });

  it('adds the script once for concurrent calls', async () => {
    const loadTurnstile = await importLoader();

    const first = loadTurnstile();
    const second = loadTurnstile();
    window.turnstile = fakeApi;
    addedScripts[0].dispatchEvent(new Event('load'));

    expect(addedScripts).toHaveLength(1);
    await expect(Promise.all([first, second])).resolves.toEqual([
      fakeApi,
      fakeApi,
    ]);
  });

  it('rejects when the script cannot be loaded, and adds a new one on the next call', async () => {
    const loadTurnstile = await importLoader();

    const failing = loadTurnstile();
    addedScripts[0].dispatchEvent(new Event('error'));
    await expect(failing).rejects.toThrow();

    const retry = loadTurnstile();
    expect(addedScripts).toHaveLength(2);
    window.turnstile = fakeApi;
    addedScripts[1].dispatchEvent(new Event('load'));
    await expect(retry).resolves.toBe(fakeApi);
  });

  it('rejects when the script loads but the API is missing', async () => {
    const loadTurnstile = await importLoader();

    const loading = loadTurnstile();
    addedScripts[0].dispatchEvent(new Event('load'));

    await expect(loading).rejects.toThrow();
  });
});

import { render, screen } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { App } from './App';

afterEach(() => vi.unstubAllGlobals());

test('mostra a API como online quando /api/health responde ok', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  render(<App />);
  expect(await screen.findByText('online')).toBeInTheDocument();
});

test('mostra a API como offline quando a requisição falha', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('rede')));
  render(<App />);
  expect(await screen.findByText('offline')).toBeInTheDocument();
});

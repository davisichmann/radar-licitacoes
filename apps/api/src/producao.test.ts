import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './config.js';
import type { Queryable } from './db/queryable.js';

const bancoOk: Queryable = { query: async () => ({ rows: [] }) as never };

// Um "front compilado" de mentira, só com o necessário para o teste.
const pastaWeb = mkdtempSync(join(tmpdir(), 'radar-web-'));
writeFileSync(join(pastaWeb, 'index.html'), '<!doctype html><title>Radar</title>');
mkdirSync(join(pastaWeb, 'assets'));
writeFileSync(join(pastaWeb, 'assets', 'index-abc123.js'), 'console.log(1)');

const app = buildApp({ db: bancoOk, prefixo: '/api', pastaWeb });
afterAll(() => app.close());
const html = { accept: 'text/html,application/xhtml+xml' };

describe('em produção, a API também serve o site', () => {
  it('serve o index.html sem cache e os assets com cache longo', async () => {
    const pagina = await app.inject({ url: '/', headers: html });
    expect(pagina.statusCode).toBe(200);
    expect(pagina.body).toContain('<title>Radar</title>');
    expect(pagina.headers['cache-control']).toBe('no-cache');

    const asset = await app.inject({ url: '/assets/index-abc123.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('rotas do React Router (ex.: /perfis/7) recebem o index.html', async () => {
    const res = await app.inject({ url: '/perfis/7', headers: html });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Radar</title>');
  });

  it('a API fica em /api, e rota inexistente da API é 404 em JSON (não o site)', async () => {
    expect((await app.inject({ url: '/api/health' })).json()).toEqual({ status: 'ok', db: 'up' });
    const res = await app.inject({ url: '/api/nao-existe', headers: html });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ erro: 'nao_encontrado' });
  });

  it('manda os cabeçalhos de segurança', async () => {
    const res = await app.inject({ url: '/', headers: html });
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('configuração de produção', () => {
  const base = { NODE_ENV: 'production', DATABASE_URL: 'postgres://u:s@db:5432/radar' };
  const completa = {
    ...base,
    APP_URL: 'https://radar.exemplo.com.br',
    SEGREDO: 'x'.repeat(43),
    SMTP_URL: 'smtps://resend:re_123@smtp.resend.com:465',
    EMAIL_REMETENTE: 'Radar <alertas@radar.exemplo.com.br>',
  };

  it('aceita uma configuração completa e usa a PORT da plataforma', () => {
    expect(loadEnv({ ...completa, PORT: '8080' }).API_PORT).toBe(8080);
  });

  it('recusa subir com os padrões de desenvolvimento', () => {
    expect(() => loadEnv(base)).toThrow(/APP_URL[\s\S]*SEGREDO/);
    expect(() => loadEnv({ ...completa, APP_URL: 'http://radar.exemplo.com.br' })).toThrow(/https/);
    expect(() => loadEnv({ ...completa, SMTP_URL: 'smtp://localhost:1025' })).toThrow(/SMTP_URL/);
    expect(() => loadEnv({ ...completa, EMAIL_REMETENTE: 'Radar <alertas@radar.local>' })).toThrow(
      /EMAIL_REMETENTE/,
    );
  });

  it('sem SMTP_URL, sobe com os alertas por e-mail desligados (vazio conta como ausente)', () => {
    const semEmail = { ...completa, SMTP_URL: undefined, EMAIL_REMETENTE: undefined };
    expect(loadEnv(semEmail).SMTP_URL).toBeUndefined();
    expect(loadEnv({ ...semEmail, SMTP_URL: '' }).SMTP_URL).toBeUndefined();
  });

  it('em desenvolvimento, os padrões continuam valendo', () => {
    expect(loadEnv({ DATABASE_URL: base.DATABASE_URL }).SMTP_URL).toBe('smtp://localhost:1025');
  });
});

describe('compressão', () => {
  it('comprime as respostas quando o navegador aceita', async () => {
    const grande = buildApp({ db: bancoOk, prefixo: '/api', pastaWeb });
    writeFileSync(join(pastaWeb, 'assets', 'grande.js'), 'console.log("radar");\n'.repeat(500));
    const res = await grande.inject({
      url: '/assets/grande.js',
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(res.headers['content-encoding']).toMatch(/br|gzip/);
    await grande.close();
  });
});

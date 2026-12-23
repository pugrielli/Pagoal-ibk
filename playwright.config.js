// playwright.config.js
require('dotenv').config({ quiet: true });
const { defineConfig, devices } = require('@playwright/test');

// ID único da execução: separa as sessões salvas (.auth/<RUN_ID>) e serve para
// marcar transações (descrição/centavos). Definido aqui, no processo principal,
// e herdado pelos workers.
if (!process.env.RUN_ID) {
  process.env.RUN_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
}

module.exports = defineConfig({
  testDir: './tests',
  outputDir: 'test-results',

  timeout: 90_000,
  expect: { timeout: 10_000 },

  // Paralelismo só entre arquivos (contas diferentes). Dentro de um arquivo,
  // os testes rodam em ordem; os de alçada ainda usam test.describe.configure({ mode: 'serial' }).
  fullyParallel: false,
  workers: process.env.CI ? 1 : 2,

  // Sem retry automático: repetir um teste que movimenta dinheiro pode duplicar
  // a transação (e quebrar o saldo neutro).
  retries: 0,
  forbidOnly: !!process.env.CI,

  // Monocart: relatório HTML único (gráficos, agrupado por arquivo/describe, passos
  // Dado/Quando/Então). Abrir: npm run relatorio. Fica em relatorio/ (gitignored).
  reporter: [
    ['list'],
    [
      'monocart-reporter',
      {
        name: 'IBK PaGoal · Testes automatizados (HML)',
        outputFile: './relatorio/index.html',
      },
    ],
  ],

  use: {
    baseURL: process.env.BASE_URL || 'https://app.hml.conta.pagoal.com.br',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',

    // Requisições de service worker escapam do context.route; bloqueando, a trava
    // de rede da NOVA ERA (fixtures/guard.js) enxerga tudo.
    serviceWorkers: 'block',

    actionTimeout: 15_000,
    navigationTimeout: 45_000,

    // O trace grava os valores digitados (senha, PIN). Fica desligado por padrão;
    // ligue só para depurar localmente com TRACE=1 e não anexe o trace em lugar nenhum.
    trace: process.env.TRACE === '1' ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});

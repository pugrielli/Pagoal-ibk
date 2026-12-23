// utils/espera.js
// Esperas de sincronização para Page Objects e flows (que não usam expect).
// Cada função espera um estado da tela e, se ele não vier a tempo, lança Error com
// mensagem em português. Asserções de regra ficam nos testes, com expect.

const TEMPO_PADRAO_MS = 10_000;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera o elemento ficar visível. */
async function aguardarVisivel(locator, mensagem, timeout = TEMPO_PADRAO_MS) {
  try {
    await locator.waitFor({ state: 'visible', timeout });
  } catch {
    throw new Error(`${mensagem} (esperou ${timeout / 1000}s)`);
  }
}

/** Espera o elemento sumir (ou não existir). */
async function aguardarOculto(locator, mensagem, timeout = TEMPO_PADRAO_MS) {
  try {
    await locator.waitFor({ state: 'hidden', timeout });
  } catch {
    throw new Error(`${mensagem} (esperou ${timeout / 1000}s)`);
  }
}

/**
 * Repete `condicao` até ela devolver verdadeiro.
 * @param {() => Promise<boolean>|boolean} condicao
 */
async function aguardarCondicao(condicao, mensagem, timeout = TEMPO_PADRAO_MS, intervaloMs = 200) {
  const limite = Date.now() + timeout;
  let ultimoErro = null;
  while (Date.now() < limite) {
    try {
      if (await condicao()) return;
    } catch (e) {
      ultimoErro = e;
    }
    await dormir(intervaloMs);
  }
  throw new Error(`${mensagem} (esperou ${timeout / 1000}s)` + (ultimoErro ? `: ${ultimoErro.message}` : ''));
}

/** Espera o elemento ficar visível e habilitado. */
async function aguardarHabilitado(locator, mensagem, timeout = TEMPO_PADRAO_MS) {
  await aguardarVisivel(locator, mensagem, timeout);
  await aguardarCondicao(() => locator.isEnabled(), mensagem, timeout);
}

/** Espera a URL casar com o padrão. A mensagem de erro mostra só o caminho (sem query). */
async function aguardarUrl(page, padrao, mensagem, timeout = TEMPO_PADRAO_MS) {
  try {
    await page.waitForURL(padrao, { timeout });
  } catch {
    throw new Error(`${mensagem} (URL atual: ${new URL(page.url()).pathname}; esperou ${timeout / 1000}s)`);
  }
}

module.exports = {
  TEMPO_PADRAO_MS,
  dormir,
  aguardarVisivel,
  aguardarOculto,
  aguardarCondicao,
  aguardarHabilitado,
  aguardarUrl,
};

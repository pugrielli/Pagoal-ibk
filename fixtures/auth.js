// fixtures/auth.js
// Login isolado + reaproveitamento de sessão (storageState + sessionStorage).
//
// Regra: um login por usuário por execução. A sessão fica em
// .auth/<RUN_ID>/<massa>__<papel>.json (cookies/localStorage) e
// .auth/<RUN_ID>/<massa>__<papel>.session.json (sessionStorage, onde o IBK guarda
// o session-token). Ela é reaproveitada pelos testes e workers
// da mesma execução. Uma nova execução (novo RUN_ID) loga de novo, o que também
// cobre a regra "após mudar algo no Backoffice, deslogar e logar".
//
// O login roda num navegador próprio, fora dos fixtures do Playwright Test,
// para que senha e código SMS não apareçam em trace, vídeo ou screenshot.

const fs = require('fs');
const path = require('path');
const { test: base, expect, chromium } = require('@playwright/test');
const { massas } = require('../data/massas');
const { entrarComSucesso } = require('../flows/loginFlow');

// Normalmente vem do playwright.config.js. A reserva garante marcadores únicos
// (fixtures/guard.js) mesmo se o config não rodar; nesse caso vale por worker.
if (!process.env.RUN_ID) {
  process.env.RUN_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
}
const RUN_ID = process.env.RUN_ID;
const DIR_SESSOES = path.join(__dirname, '..', '.auth', RUN_ID);
const ESPERA_MAX_LOCK_MS = 180_000;
// Em HML a sessão cai entre 24 e 32 min após o login (16/12/2026). Uma sessão salva
// mais velha que isto é descartada e o login é refeito. Ajustável por SESSAO_VALIDA_MIN.
const SESSAO_VALIDA_MS = Number(process.env.SESSAO_VALIDA_MIN || 20) * 60_000;

/** Sessão salva existe e ainda está dentro da validade. */
function verificarSessaoValida(arquivo) {
  try {
    return Date.now() - fs.statSync(arquivo).mtimeMs < SESSAO_VALIDA_MS;
  } catch {
    return false;
  }
}

/**
 * @typedef {{ massa: string, papel?: string }} RefUsuario
 *   massa = chave em data/massas.js (ex.: 'escrowPJ'); papel = chave em usuarios (padrão 'titular').
 */

/** Resolve a referência no catálogo e valida que as credenciais existem no .env. */
function resolverUsuario(ref) {
  if (!ref || !ref.massa) {
    throw new Error('Usuário não informado: use { massa: "<chave em data/massas.js>", papel: "<papel>" }');
  }
  const papel = ref.papel || 'titular';
  const massa = massas[ref.massa];
  if (!massa) {
    throw new Error(`Massa "${ref.massa}" não existe em data/massas.js`);
  }
  const usuario = massa.usuarios && massa.usuarios[papel];
  if (!usuario) {
    throw new Error(
      `Papel "${papel}" não existe na massa "${ref.massa}". Disponíveis: ${Object.keys(massa.usuarios || {}).join(', ')}`
    );
  }
  if (!usuario.user || !usuario.pass) {
    throw new Error(`Credenciais de ${ref.massa}/${papel} não preenchidas no .env`);
  }
  return { chave: ref.massa, papel, massa, usuario };
}

function montarArquivoSessao(chaveMassa, papel) {
  return path.join(DIR_SESSOES, `${chaveMassa}__${papel}.json`);
}

function montarArquivoSessionStorage(arquivoStorageState) {
  return arquivoStorageState.replace(/\.json$/, '.session.json');
}

/**
 * Reinjeta no contexto o sessionStorage salvo no login (sem ele a sessão abre deslogada).
 * Injeta uma vez por aba: a marca em window.name evita sobrescrever o que o app
 * mudar depois (renovação de token, troca de conta) e evita "relogar" após um logout.
 * @param {import('@playwright/test').BrowserContext} context
 * @param {RefUsuario} ref
 */
async function restaurarSessionStorage(context, ref) {
  const { chave, papel } = resolverUsuario(ref);
  const arquivo = montarArquivoSessionStorage(montarArquivoSessao(chave, papel));
  const { origem, itens } = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  await context.addInitScript(
    ({ origem, itens }) => {
      const MARCA = 'autpagoal-sessao';
      if (location.origin !== origem || window.name.includes(MARCA)) return;
      for (const [k, v] of Object.entries(itens)) sessionStorage.setItem(k, v);
      window.name = `${window.name} ${MARCA}`.trim();
    },
    { origem, itens }
  );
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Faz o login de verdade e grava o storageState (de forma atômica). */
async function fazerLogin(usuario, destino) {
  const browser = await chromium.launch({ headless: process.env.HEADED_LOGIN !== '1' });
  try {
    const context = await browser.newContext({
      baseURL: process.env.BASE_URL || 'https://app.hml.conta.pagoal.com.br',
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
    });
    const page = await context.newPage();
    if (!usuario.user || !usuario.pass) throw new Error('Login: usuário ou senha vazios (confira o .env)');
    if (!process.env.SMS_CODE_HML) throw new Error('Login: SMS_CODE_HML está vazio no .env');
    // Pelo loginFlow: respeita os 60 s entre SMS do mesmo usuário (inclusive entre
    // execuções seguidas), registra o SMS e zera os contadores da trava de bloqueio.
    await entrarComSucesso(page, { user: usuario.user, pass: usuario.pass }, process.env.SMS_CODE_HML);

    // O IBK guarda a sessão (session-token, chaves do dispositivo, conta ativa) no
    // sessionStorage, que o storageState do Playwright NÃO salva. Gravamos à parte.
    const itens = await page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)));
    if (!itens['session-token']) {
      throw new Error('Login terminou sem "session-token" no sessionStorage: o IBK mudou a forma de guardar a sessão?');
    }
    const tmpSession = `${montarArquivoSessionStorage(destino)}.${process.pid}.tmp`;
    fs.writeFileSync(tmpSession, JSON.stringify({ origem: new URL(page.url()).origin, itens }));
    fs.renameSync(tmpSession, montarArquivoSessionStorage(destino));

    // O storageState é gravado por último: a existência dele marca "sessão pronta".
    const temporario = `${destino}.${process.pid}.tmp`;
    await context.storageState({ path: temporario });
    fs.renameSync(temporario, destino);
  } finally {
    await browser.close();
  }
}

/**
 * Devolve o caminho do storageState do usuário, logando só se ainda não houver
 * sessão nesta execução. Um lock em arquivo evita dois workers logando o mesmo
 * usuário ao mesmo tempo (dois SMS, uma sessão derrubando a outra).
 * @param {RefUsuario} ref
 */
async function obterStorageState(ref) {
  const { chave, papel, usuario } = resolverUsuario(ref);
  const destino = montarArquivoSessao(chave, papel);
  if (verificarSessaoValida(destino)) return destino;

  fs.mkdirSync(DIR_SESSOES, { recursive: true });
  const lock = `${destino}.lock`;
  const inicio = Date.now();

  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'));
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (verificarSessaoValida(destino)) return destino;
      if (Date.now() - inicio > ESPERA_MAX_LOCK_MS) {
        throw new Error(`Tempo esgotado esperando o login de ${chave}/${papel} em outro worker (lock: ${lock})`);
      }
      await esperar(1000);
    }
  }

  try {
    if (!verificarSessaoValida(destino)) await fazerLogin(usuario, destino);
    return destino;
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/** Força novo login do usuário na próxima chamada (ex.: permissões mudaram). */
function descartarSessao(ref) {
  const { chave, papel } = resolverUsuario(ref);
  const arquivo = montarArquivoSessao(chave, papel);
  fs.rmSync(arquivo, { force: true });
  fs.rmSync(montarArquivoSessionStorage(arquivo), { force: true });
}

const test = base.extend({
  /**
   * Usuário do `page` padrão do teste. Ex.:
   *   test.use({ usuario: { massa: 'escrowPJ', papel: 'titular' } });
   * Sem isso, o `page` abre deslogado.
   */
  usuario: [null, { option: true }],

  storageState: async ({ usuario, storageState }, use) => {
    await use(usuario ? await obterStorageState(usuario) : storageState);
  },

  context: async ({ context, usuario }, use) => {
    if (usuario) await restaurarSessionStorage(context, usuario);
    await use(context);
  },

  /**
   * Abre sessões extras no mesmo teste (fluxos multiusuário: solicitante + aprovadores).
   *   const aprovador = await abrirSessao({ massa: 'movimentoPJ', papel: 'aprovador1' });
   *   await aprovador.page.goto('/');
   * Os contextos são fechados ao fim do teste.
   */
  abrirSessao: async ({ browser, baseURL, locale, timezoneId, serviceWorkers }, use) => {
    const contextos = [];
    await use(async (ref) => {
      const context = await browser.newContext({
        storageState: await obterStorageState(ref),
        baseURL,
        locale,
        timezoneId,
        serviceWorkers,
      });
      contextos.push(context);
      await restaurarSessionStorage(context, ref);
      const page = await context.newPage();
      return { context, page, ref: { massa: ref.massa, papel: ref.papel || 'titular' } };
    });
    for (const context of contextos) await context.close().catch(() => {});
  },
});

module.exports = { test, expect, obterStorageState, descartarSessao, resolverUsuario };

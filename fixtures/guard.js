// fixtures/guard.js
// TRAVA DE VOTO + identificação das transações do teste + checagem de massa.
//
// Regra: um teste só pode aprovar ou reprovar transações que ELE MESMO criou.
// As contas (inclusive a NOVA ERA) têm pendências reais de terceiros; votar numa
// delas é proibido. Os testes devem importar `test`/`expect` DESTE arquivo.
//
// Como funciona:
//  1. Toda transação criada pelo teste nasce de execucao.novaTransacao(): ela recebe
//     um marcador único (com o RUN_ID) para a descrição e um valor com centavos únicos.
//  2. Antes de votar, o Page Object chama execucao.autorizarVoto(page, transacao, { escopo }).
//     Isso confere, NA TELA (no detalhe/linha que vai receber o voto), que aquela
//     transação é a do teste. Se for, libera UM voto naquela sessão por alguns segundos.
//  3. Na rede, em todo contexto (page padrão e sessões de abrirSessao), qualquer
//     requisição que altera dados (POST/PUT/PATCH/DELETE) com URL de voto é
//     BLOQUEADA se não houver autorização válida. Bloqueio reprova o teste no final.
//
// Calibragem pendente: PADRAO_VOTO_URL e LIMITE_REQUISICOES_POR_VOTO foram
// escritos sem conhecer os endpoints reais. Se a trava barrar algo legítimo, o teste
// falha com o caminho barrado: refine o padrão (mais preciso, nunca mais permissivo).
//
// ATENÇÃO: page.route/context.route registrados DEPOIS desta trava têm precedência
// sobre ela. Testes e Page Objects NÃO devem interceptar requisições de
// aprovação/reprovação; se precisarem de route, que seja só para GET e com fallback().

const { test: base, expect } = require('./auth');
const { formatarValor, validarValor } = require('../utils/valores');

const RUN_ID = process.env.RUN_ID; // garantido por fixtures/auth.js
const METODOS_QUE_ALTERAM = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PADRAO_VOTO_URL = /(aprov|reprov|approv|reject|recus|vot[eo]|decis)/i;
const JANELA_VOTO_MS = 20_000;
const LIMITE_REQUISICOES_POR_VOTO = 1;

class VotoNaoAutorizadoError extends Error {
  constructor(mensagem) {
    super(`TRAVA DE VOTO: ${mensagem}`);
    this.name = 'VotoNaoAutorizadoError';
  }
}

class MassaCorrompidaError extends Error {
  constructor(mensagem) {
    super(`Massa corrompida: ${mensagem}`);
    this.name = 'MassaCorrompidaError';
  }
}

// ------------------------------------------------------------ valores

// Semente dos centavos: muda a cada execução, para não repetir valores entre runs.
const SEMENTE = Number(String(RUN_ID).replace(/\D/g, '').slice(-6) || 0);
let contadorNoWorker = 0;

// ------------------------------------------------------------ execução do teste

function normalizarTexto(texto) {
  return String(texto || '').replace(/\s+/g, ' ');
}

function criarExecucao(testInfo, autorizacoes) {
  const transacoes = [];

  return {
    runId: RUN_ID,
    transacoes,

    /**
     * Cria a identidade de uma transação do teste. Use a descrição e o valor
     * devolvidos ao preencher Pix/transferência.
     *   const t = execucao.novaTransacao({ texto: 'Pix ida', reais: 1 });
     *   await enviarPix({ ..., transacao: t });   // flows/pixFlow.js
     * @param {{ texto?: string, reais?: number, tipo?: string, valor?: number }} [opcoes]
     *   reais: parte inteira do valor (padrão 1); os centavos são únicos.
     *   valor: valor exato (ex.: o mesmo valor em todas as pernas de um rodízio, para
     *   o saldo voltar ao início). O marcador da descrição continua único.
     */
    novaTransacao({ texto = 'Teste automatizado', reais = 1, tipo = 'desconhecido', valor: fixo } = {}) {
      contadorNoWorker += 1;
      const n = contadorNoWorker;
      const marcador = `AUT${RUN_ID}W${testInfo.workerIndex}N${n}`;
      const centavos = ((SEMENTE + testInfo.workerIndex * 31 + n * 7) % 99) + 1;
      const valor = validarValor(fixo !== undefined ? fixo : Math.floor(reais) + centavos / 100);
      const transacao = Object.freeze({ tipo, marcador, descricao: `${texto} ${marcador}`, valor });
      transacoes.push(transacao);
      return transacao;
    },

    /**
     * Libera UM voto (aprovar ou reprovar) na sessão da `page`, por JANELA_VOTO_MS,
     * depois de conferir na tela que o voto vai para uma transação deste teste.
     * @param {import('@playwright/test').Page} page sessão que vai votar
     * @param {object} transacao objeto devolvido por novaTransacao()
     * @param {{ escopo: import('@playwright/test').Locator, aceitarSoValor?: boolean }} opcoes
     *   escopo: o detalhe/linha da transação que vai receber o voto (NÃO a página inteira).
     *   aceitarSoValor: só para telas que não mostram a descrição; aceita o valor único.
     */
    async autorizarVoto(page, transacao, { escopo, aceitarSoValor = false } = {}) {
      if (!transacoes.includes(transacao)) {
        throw new VotoNaoAutorizadoError(
          'a transação não foi criada por este teste (use o objeto devolvido por execucao.novaTransacao()).'
        );
      }
      if (!escopo || typeof escopo.innerText !== 'function') {
        throw new VotoNaoAutorizadoError(
          'informe { escopo }: o Locator do detalhe/linha que vai receber o voto.'
        );
      }

      const texto = normalizarTexto(await escopo.innerText());
      const temMarcador = texto.includes(transacao.marcador);
      const temValor = texto.includes(formatarValor(transacao.valor));

      if (!temMarcador && !(aceitarSoValor && temValor)) {
        throw new VotoNaoAutorizadoError(
          `a tela não mostra a transação do teste (marcador ${transacao.marcador}` +
            (aceitarSoValor ? ` nem valor R$ ${formatarValor(transacao.valor)}` : '') +
            '). Voto cancelado: pode ser uma pendência real.'
        );
      }

      autorizacoes.set(page.context(), {
        transacao,
        ate: Date.now() + JANELA_VOTO_MS,
        restantes: LIMITE_REQUISICOES_POR_VOTO,
      });
    },

    /** Encerra a autorização da sessão (chamar depois do voto). */
    revogarVoto(page) {
      autorizacoes.delete(page.context());
    },
  };
}

// ------------------------------------------------------------ proteção de rede

function extrairCaminho(url) {
  try {
    return new URL(url).pathname; // sem query string: não vaza token em log
  } catch {
    return '(url inválida)';
  }
}

async function protegerContexto(context, rotulo, autorizacoes, bloqueios) {
  await context.route('**/*', async (route) => {
    const req = route.request();
    // Só o caminho: a telemetria (/g/collect) leva na query a URL da página (/aprovacao/...) e dava falso positivo.
    if (!METODOS_QUE_ALTERAM.has(req.method()) || !PADRAO_VOTO_URL.test(extrairCaminho(req.url()))) {
      return route.fallback();
    }

    const aut = autorizacoes.get(context);
    if (aut && aut.ate > Date.now() && aut.restantes > 0) {
      aut.restantes -= 1;
      if (aut.restantes === 0) autorizacoes.delete(context);
      return route.fallback();
    }

    autorizacoes.delete(context);
    bloqueios.push(`${req.method()} ${extrairCaminho(req.url())} (${rotulo})`);
    return route.abort('blockedbyclient');
  });
}

const montarRotulo = (ref) => (ref ? `${ref.massa}/${ref.papel || 'titular'}` : 'sessão sem usuário');

// ------------------------------------------------------------ checagem de massa

/** Lança "massa corrompida" com a mensagem dada. */
function falharMassaCorrompida(mensagem) {
  throw new MassaCorrompidaError(mensagem);
}

/**
 * Roda uma checagem barata da massa no início do teste. Se falhar, o erro sai
 * como "massa corrompida" (problema de dado), não como bug do sistema.
 *   await checarMassa('conta ativa = 390330', async () => { expect((await home.lerContaAtiva()).conta).toBe('390330'); });
 */
async function checarMassa(descricao, verificacao) {
  try {
    await verificacao();
  } catch (e) {
    throw new MassaCorrompidaError(`${descricao}. Diferente do catálogo (data/massas.js). Detalhe: ${e.message}`);
  }
}

// ------------------------------------------------------------ fixtures

const test = base.extend({
  // Estado interno compartilhado pelas sessões do teste.
  _trava: async ({}, use) => {
    await use({ autorizacoes: new Map(), bloqueios: [] });
  },

  execucao: async ({ _trava }, use, testInfo) => {
    await use(criarExecucao(testInfo, _trava.autorizacoes));
  },

  context: async ({ context, usuario, _trava }, use) => {
    await protegerContexto(context, montarRotulo(usuario), _trava.autorizacoes, _trava.bloqueios);
    await use(context);
  },

  abrirSessao: async ({ abrirSessao, _trava }, use) => {
    await use(async (ref) => {
      const sessao = await abrirSessao(ref);
      await protegerContexto(sessao.context, montarRotulo(ref), _trava.autorizacoes, _trava.bloqueios);
      return sessao;
    });
  },

  // Trava automática: vale para todo teste, sem precisar pedir.
  travaDeVoto: [
    async ({ _trava }, use) => {
      await use();
      if (_trava.bloqueios.length > 0) {
        throw new VotoNaoAutorizadoError(
          'o teste tentou votar sem autorização (transação que não é dele) e foi bloqueado:\n  - ' +
            _trava.bloqueios.join('\n  - ')
        );
      }
    },
    { auto: true },
  ],
});

module.exports = {
  test,
  expect,
  VotoNaoAutorizadoError,
  MassaCorrompidaError,
  falharMassaCorrompida,
  checarMassa,
};

// flows/aprovacaoFlow.js
// Sequências da Aprovação que passam por mais de uma tela:
//   criarPixPendente:  Área Pix (envio real) -> detalhe da aprovação da pendência criada
//   reprovarPendencia: detalhe da aprovação -> PIN -> voto REPROVE -> lista
//   limparPendencia:   reprova a pendência do teste se ela ainda estiver pendente (limpeza)
// Sem expect: devolvem o que a tela mostrou e o teste confere.
// ENVIAM PIX REAL / VOTAM: só com transações de execucao.novaTransacao(). O id vem
// SEMPRE do próprio envio (nunca de uma lista: há pendências reais de terceiros).

const { AprovacaoPage } = require('../pages/AprovacaoPage');
const { enviarPix } = require('./pixFlow');
const { massas } = require('../data/massas');
const { falharMassaCorrompida } = require('../fixtures/guard');

/**
 * Envia um Pix de uma conta COM alçada e devolve a pendência criada.
 * Se o Pix for executado direto, a alçada da origem diverge do catálogo: massa corrompida.
 * @param {{ page, origem: string, destino: string, transacao: object }} dados
 * @returns {Promise<{ id: string, contato: object, confirmacao: object }>}
 */
async function criarPixPendente({ page, origem, destino, transacao }) {
  const { contato, confirmacao, resultado } = await enviarPix({ page, origem, destino, transacao });
  if (resultado.situacao !== 'pendente' || !resultado.id) {
    falharMassaCorrompida(
      `o Pix de ${origem} foi "${resultado.situacao}", mas a conta deveria ter alçada ${massas[origem].alcada} ` +
        '(ficar pendente). ATENÇÃO: o Pix foi EXECUTADO; confira o saldo.'
    );
  }
  return { id: resultado.id, contato, confirmacao };
}

/**
 * Reprova, com o titular da massa, a pendência criada pelo PRÓPRIO teste.
 * @returns {Promise<{ voto: { status: number, corpo: object|null } }>}
 */
async function reprovarPendencia({ page, massa, id, transacao, execucao }) {
  const aprovacao = new AprovacaoPage(page);
  if (!page.url().includes(`/aprovacao/detalhe-aprovacao/${id}`)) await aprovacao.abrirDetalhe(id);
  else await aprovacao.aguardarDetalhe(id);
  const voto = await aprovacao.reprovar({ execucao, transacao, pin: massas[massa].usuarios.titular.pin });
  return { voto };
}

/**
 * Limpeza: se a pendência do teste ainda estiver pendente, reprova (o Pix não é executado).
 * Não lança erro: a limpeza não deve esconder a falha original do teste.
 * @returns {Promise<string>} o que aconteceu ('reprovada', 'já decidida' ou 'falhou: ...')
 */
async function limparPendencia({ page, massa, id, transacao, execucao }) {
  if (!id) return 'sem pendência';
  try {
    const aprovacao = new AprovacaoPage(page);
    await aprovacao.abrirDetalhe(id);
    if ((await aprovacao.lerBotoesVoto()).reprovar !== 'habilitado') return 'já decidida';
    const { voto } = await reprovarPendencia({ page, massa, id, transacao, execucao });
    return voto.status === 200 ? 'reprovada' : `falhou: voto respondeu ${voto.status}`;
  } catch (e) {
    return `falhou: ${e.message}`;
  }
}

module.exports = { criarPixPendente, reprovarPendencia, limparPendencia };

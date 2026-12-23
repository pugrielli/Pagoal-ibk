// flows/pixFlow.js
// Sequências do Pix que passam por mais de uma tela:
//   enviarPix:        Área Pix (etapas 1-3 + PIN) -> comprovante OU detalhe da aprovação
//   aprovarPendencia: detalhe da aprovação -> PIN -> voto
// Sem expect: os flows devolvem o que a tela mostrou e o teste confere.
// ENVIAM PIX REAL / VOTAM: use só com transações de execucao.novaTransacao().

const { PixPage } = require('../pages/PixPage');
const { AprovacaoPage } = require('../pages/AprovacaoPage');
const { massas, obterContatoPix } = require('../data/massas');
const { checarMassa } = require('../fixtures/guard');

/**
 * Envia um Pix do titular da massa `origem` para o contato fixo de `destino`.
 * @param {{ page: import('@playwright/test').Page, origem: string, destino: string, transacao: object }} dados
 *   transacao: objeto de execucao.novaTransacao() (valor e descrição únicos).
 * @returns {Promise<{ contato: object, confirmacao: object, resultado: { situacao: 'executado'|'pendente', id: string } }>}
 */
async function enviarPix({ page, origem, destino, transacao }) {
  const contato = obterContatoPix(origem, destino);
  const pix = new PixPage(page);
  await pix.abrir();
  await checarMassa(`contato Pix "${contato.apelido}" existe em ${origem} (data/massas.js)`, () =>
    pix.selecionarContato(contato.apelido)
  );
  await pix.preencherValor(transacao.valor);
  await pix.avancarParaConfirmacao();
  await pix.preencherDescricao(transacao.descricao);
  const confirmacao = await pix.lerConfirmacao();

  await pix.abrirPin();
  await pix.enviarComPin(massas[origem].usuarios.titular.pin);
  const resultado = await pix.aguardarResultado();
  return { contato, confirmacao, resultado };
}

/**
 * Aprova, com o titular da massa, a pendência criada pelo PRÓPRIO teste.
 * O id deve ser o devolvido por enviarPix (nunca escolhido numa lista: há pendências de terceiros).
 * @param {{ page: import('@playwright/test').Page, massa: string, id: string, transacao: object, execucao: object }} dados
 * @returns {Promise<{ status: { faltam: number, total: number }, detalhe: object, voto: { status: number, corpo: object|null } }>}
 */
async function aprovarPendencia({ page, massa, id, transacao, execucao }) {
  const aprovacao = new AprovacaoPage(page);
  if (!page.url().includes(`/aprovacao/detalhe-aprovacao/${id}`)) await aprovacao.abrirDetalhe(id);
  else await aprovacao.aguardarDetalhe(id);
  const status = await aprovacao.lerStatus();
  const detalhe = await aprovacao.lerDetalhe();
  const voto = await aprovacao.aprovar({ execucao, transacao, pin: massas[massa].usuarios.titular.pin });
  return { status, detalhe, voto };
}

module.exports = { enviarPix, aprovarPendencia };

// flows/transferenciaFlow.js
// Sequências da Transferência entre contas PaGoal que passam por mais de uma tela:
//   enviarTransferencia: Transferência (etapas 1-3 + PIN) -> comprovante OU detalhe da aprovação
// A aprovação de uma pendência é a mesma do Pix: aprovarPendencia (flows/pixFlow.js).
// Sem expect: os flows devolvem o que a tela mostrou e o teste confere.
// ENVIA TRANSFERÊNCIA REAL: use só com transações de execucao.novaTransacao().

const { TransferenciaPage } = require('../pages/TransferenciaPage');
const { massas, obterContatoTransferencia } = require('../data/massas');
const { checarMassa } = require('../fixtures/guard');

/**
 * Transfere do titular da massa `origem` para o contato fixo de `destino`.
 * A transferência não tem descrição: a transação é identificada pelo valor único.
 * @param {{ page: import('@playwright/test').Page, origem: string, destino: string, transacao: object }} dados
 * @returns {Promise<{ contato: object, destinoEtapaValor: object, confirmacao: object,
 *   resultado: { situacao: 'executado'|'pendente', id: string } }>}
 */
async function enviarTransferencia({ page, origem, destino, transacao }) {
  const contato = obterContatoTransferencia(origem, destino);
  const transferencia = new TransferenciaPage(page);
  await transferencia.abrir();
  await checarMassa(`contato de transferência "${contato.nome}" (conta ${contato.conta}) existe em ${origem}`, () =>
    transferencia.selecionarContato(contato)
  );
  const destinoEtapaValor = await transferencia.lerDestinoEtapaValor();
  // Trava: nunca enviar para uma conta diferente da do catálogo.
  if (destinoEtapaValor.conta !== contato.conta) {
    throw new Error(`A etapa 2 mostra a conta ${destinoEtapaValor.conta}, mas o contato do catálogo é a ${contato.conta}. Envio cancelado.`);
  }
  await transferencia.preencherValor(transacao.valor);
  await transferencia.avancarParaConfirmacao();
  const confirmacao = await transferencia.lerConfirmacao();

  await transferencia.abrirPin();
  await transferencia.enviarComPin(massas[origem].usuarios.titular.pin);
  const resultado = await transferencia.aguardarResultado();
  return { contato, destinoEtapaValor, confirmacao, resultado };
}

module.exports = { enviarTransferencia };

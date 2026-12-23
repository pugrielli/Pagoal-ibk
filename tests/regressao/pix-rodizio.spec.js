// tests/regressao/pix-rodizio.spec.js
// Pix em rodízio entre tipos de conta, com saldo neutro:
//   Escrow PF2 -> Escrow PJ -> Movimento PF -> Escrow PF2
// Cada conta envia o MESMO valor (centavos únicos da execução) para a seguinte,
// então no fim todas voltam ao saldo inicial.
// Conta com alçada (Escrow PF2 = 1): o Pix fica pendente e a própria titular aprova.
//
// ENVIA PIX REAL (HML). Sem retry (playwright.config.js): se uma perna falhar,
// as seguintes não rodam e o saldo fica descompensado até a próxima execução completa.

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { enviarPix, aprovarPendencia } = require('../../flows/pixFlow');
const { consultarSaldo, consultarContaAtiva } = require('../../flows/contaFlow');
const { massas, RODIZIO_PIX, PARAMETROS_PIX_RODIZIO } = require('../../data/massas');
const { formatarValor, formatarValorCampo, formatarValorDetalhe, converterParaCentavos } = require('../../utils/valores');

test.describe.configure({ mode: 'serial' });

test(
  'CT33 - Enviando Pix em rodízio entre Escrow PF2, Escrow PJ e Movimento PF com saldo neutro',
  { tag: ['@regressao'] },
  async ({ abrirSessao, execucao }) => {
    test.setTimeout(8 * 60_000);
    const sessoes = {};
    const saldoInicial = {};

    // Mesmo valor nas três pernas; o marcador da descrição é único por perna.
    const primeira = execucao.novaTransacao({
      texto: PARAMETROS_PIX_RODIZIO.textoDescricao,
      reais: PARAMETROS_PIX_RODIZIO.reais,
      tipo: 'pix',
    });
    const valor = primeira.valor;
    const valorTexto = `R$ ${formatarValor(valor)}`;

    await test.step('Dado que as contas do rodízio estão logadas e batem com o catálogo', async () => {
      for (const chave of RODIZIO_PIX) {
        sessoes[chave] = await abrirSessao({ massa: chave });
        const { page } = sessoes[chave];
        await checarMassa(`conta ativa de ${chave} = ${massas[chave].conta}`, async () => {
          expect((await consultarContaAtiva(page)).conta).toBe(massas[chave].conta);
        });
        saldoInicial[chave] = await consultarSaldo(page);
      }
    });

    await test.step(`E que ${RODIZIO_PIX[0]} tem saldo para ${valorTexto}`, async () => {
      await checarMassa(`${RODIZIO_PIX[0]} tem saldo para ${valorTexto}`, async () => {
        expect(saldoInicial[RODIZIO_PIX[0]]).toBeGreaterThanOrEqual(valor);
      });
    });

    for (const [i, origem] of RODIZIO_PIX.entries()) {
      const destino = RODIZIO_PIX[(i + 1) % RODIZIO_PIX.length];
      const transacao =
        i === 0
          ? primeira
          : execucao.novaTransacao({ texto: PARAMETROS_PIX_RODIZIO.textoDescricao, tipo: 'pix', valor });
      const { page: pageOrigem } = sessoes[origem];
      const { page: pageDestino } = sessoes[destino];
      const comAlcada = massas[origem].alcada > 0;
      let antesOrigem;
      let antesDestino;
      let envio;

      await test.step(`Quando ${origem} envia ${valorTexto} por Pix para ${destino}`, async () => {
        antesOrigem = await consultarSaldo(pageOrigem);
        antesDestino = await consultarSaldo(pageDestino);
        envio = await enviarPix({ page: pageOrigem, origem, destino, transacao });
        test.info().annotations.push({
          type: 'pix',
          description: `${origem} → ${destino}: ${envio.resultado.id} (${transacao.marcador})`,
        });
      });

      await test.step('Então a confirmação mostrou valor, descrição e destino corretos', async () => {
        const { confirmacao, contato } = envio;
        expect(confirmacao.tipo).toBe('Transferência Pix');
        expect(confirmacao.valor).toBe(formatarValorCampo(valor));
        expect(confirmacao.descricao).toBe(transacao.descricao);
        expect(confirmacao.destino).toMatchObject({
          Apelido: contato.apelido,
          Nome: contato.nomeDestino,
          Chave: contato.chave,
          'CPF/CNPJ': contato.documentoDestino,
        });
      });

      if (comAlcada) {
        await test.step(`E o Pix ficou pendente de aprovação (alçada ${massas[origem].alcada})`, async () => {
          expect(envio.resultado.situacao).toBe('pendente');
        });

        let aprovacao;
        await test.step(`Quando a titular de ${origem} aprova o Pix com o PIN`, async () => {
          aprovacao = await aprovarPendencia({
            page: pageOrigem,
            massa: origem,
            id: envio.resultado.id,
            transacao,
            execucao,
          });
        });

        await test.step('Então a aprovação foi aceita para a transação do teste', async () => {
          const alcada = massas[origem].alcada;
          expect(aprovacao.status).toEqual({ faltam: alcada, total: alcada });
          expect(aprovacao.detalhe).toMatchObject({ Valor: formatarValorDetalhe(valor), Conta: massas[destino].conta });
          expect(aprovacao.voto.status, 'aprovação recusada pelo IBK').toBe(200);
          expect(aprovacao.voto.corpo.pixInfo.description, 'aprovação voltou com outra transação').toBe(
            transacao.descricao
          );
        });
      } else {
        await test.step('E o Pix foi executado direto (comprovante)', async () => {
          expect(envio.resultado.situacao).toBe('executado');
        });
      }

      await test.step(`E o saldo de ${origem} caiu e o de ${destino} subiu ${valorTexto}`, async () => {
        expect(converterParaCentavos(await consultarSaldo(pageOrigem)), `saldo de ${origem}`).toBe(
          converterParaCentavos(antesOrigem) - converterParaCentavos(valor)
        );
        expect(converterParaCentavos(await consultarSaldo(pageDestino)), `saldo de ${destino}`).toBe(
          converterParaCentavos(antesDestino) + converterParaCentavos(valor)
        );
      });
    }

    await test.step('Então todas as contas voltaram ao saldo inicial', async () => {
      for (const chave of RODIZIO_PIX) {
        expect(converterParaCentavos(await consultarSaldo(sessoes[chave].page)), `saldo de ${chave}`).toBe(
          converterParaCentavos(saldoInicial[chave])
        );
      }
    });
  }
);

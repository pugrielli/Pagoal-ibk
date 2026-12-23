// tests/regressao/transferencia-rodizio.spec.js
// Transferência entre contas PaGoal em rodízio, com saldo neutro:
//   Escrow PF2 -> Escrow PJ -> Movimento PF -> Escrow PF2
// Cada conta transfere o MESMO valor (centavos únicos da execução) para a seguinte,
// então no fim todas voltam ao saldo inicial.
// Conta com alçada (Escrow PF2 = 1): a transferência fica pendente e a própria titular aprova.
// A transferência NÃO tem descrição: o voto é feito pelo id devolvido pelo envio e a trava
// confere o valor único no detalhe (aceitarSoValor).
//
// ENVIA TRANSFERÊNCIA REAL (HML). Sem retry (playwright.config.js): se uma perna falhar,
// as seguintes não rodam e o saldo fica descompensado até a próxima execução completa.

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { enviarTransferencia } = require('../../flows/transferenciaFlow');
const { aprovarPendencia } = require('../../flows/pixFlow');
const { consultarSaldo, consultarContaAtiva } = require('../../flows/contaFlow');
const { TIPO_TRANSACAO } = require('../../pages/TransferenciaPage');
const { massas, RODIZIO_TRANSFERENCIA, PARAMETROS_TRANSFERENCIA_RODIZIO } = require('../../data/massas');
const { formatarValor, formatarValorCampo, formatarValorDetalhe, converterParaCentavos } = require('../../utils/valores');

test.describe.configure({ mode: 'serial' });

test(
  'CT41 - Transferindo entre contas PaGoal em rodízio com saldo neutro',
  { tag: ['@regressao'] },
  async ({ abrirSessao, execucao }) => {
    test.setTimeout(8 * 60_000);
    const sessoes = {};
    const saldoInicial = {};

    // Mesmo valor nas três pernas (saldo neutro no fim do ciclo).
    const primeira = execucao.novaTransacao({
      texto: PARAMETROS_TRANSFERENCIA_RODIZIO.texto,
      reais: PARAMETROS_TRANSFERENCIA_RODIZIO.reais,
      tipo: 'transferencia',
    });
    const valor = primeira.valor;
    const valorTexto = `R$ ${formatarValor(valor)}`;

    await test.step('Dado que as contas do rodízio estão logadas e batem com o catálogo', async () => {
      for (const chave of RODIZIO_TRANSFERENCIA) {
        sessoes[chave] = await abrirSessao({ massa: chave });
        const { page } = sessoes[chave];
        await checarMassa(`conta ativa de ${chave} = ${massas[chave].conta}`, async () => {
          expect((await consultarContaAtiva(page)).conta).toBe(massas[chave].conta);
        });
        saldoInicial[chave] = await consultarSaldo(page);
      }
    });

    await test.step(`E que ${RODIZIO_TRANSFERENCIA[0]} tem saldo para ${valorTexto}`, async () => {
      await checarMassa(`${RODIZIO_TRANSFERENCIA[0]} tem saldo para ${valorTexto}`, async () => {
        expect(saldoInicial[RODIZIO_TRANSFERENCIA[0]]).toBeGreaterThanOrEqual(valor);
      });
    });

    for (const [i, origem] of RODIZIO_TRANSFERENCIA.entries()) {
      const destino = RODIZIO_TRANSFERENCIA[(i + 1) % RODIZIO_TRANSFERENCIA.length];
      const transacao =
        i === 0
          ? primeira
          : execucao.novaTransacao({ texto: PARAMETROS_TRANSFERENCIA_RODIZIO.texto, tipo: 'transferencia', valor });
      const { page: pageOrigem } = sessoes[origem];
      const { page: pageDestino } = sessoes[destino];
      const comAlcada = massas[origem].alcada > 0;
      let antesOrigem;
      let antesDestino;
      let envio;

      await test.step(`Quando ${origem} transfere ${valorTexto} para ${destino}`, async () => {
        antesOrigem = await consultarSaldo(pageOrigem);
        antesDestino = await consultarSaldo(pageDestino);
        envio = await enviarTransferencia({ page: pageOrigem, origem, destino, transacao });
        test.info().annotations.push({
          type: 'transferência',
          description: `${origem} → ${destino}: ${envio.resultado.id} (${valorTexto})`,
        });
      });

      await test.step('Então a etapa do valor e a confirmação mostraram o destino e o valor corretos', async () => {
        const { contato, destinoEtapaValor, confirmacao } = envio;
        expect(destinoEtapaValor).toMatchObject({ nome: contato.nome, conta: contato.conta });
        expect(confirmacao.tipo).toBe(TIPO_TRANSACAO);
        expect(confirmacao.valor).toBe(formatarValorCampo(valor));
        expect(confirmacao.destino).toMatchObject({ Nome: contato.nome, 'CPF/CNPJ': contato.documentoConfirmacao });
      });

      if (comAlcada) {
        await test.step(`E a transferência ficou pendente de aprovação (alçada ${massas[origem].alcada})`, async () => {
          expect(envio.resultado.situacao).toBe('pendente');
        });

        let aprovacao;
        await test.step(`Quando a titular de ${origem} aprova a transferência com o PIN`, async () => {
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
        });
      } else {
        await test.step('E a transferência foi executada direto (comprovante)', async () => {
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
      for (const chave of RODIZIO_TRANSFERENCIA) {
        expect(converterParaCentavos(await consultarSaldo(sessoes[chave].page)), `saldo de ${chave}`).toBe(
          converterParaCentavos(saldoInicial[chave])
        );
      }
    });
  }
);

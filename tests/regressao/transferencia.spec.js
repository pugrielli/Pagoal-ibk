// tests/regressao/transferencia.spec.js
// Transferência entre contas PaGoal SEM envio: atalhos, assistente, contatos, etapas e o
// modal do PIN (sem confirmar). NADA é gravado: o teste confere no fim que nenhuma
// transação foi enviada e nenhum contato foi cadastrado.
// O envio real fica no CT41 (tests/regressao/transferencia-rodizio.spec.js).
// Massa: Escrow PJ (DADOS_TRANSFERENCIA.massa), contato fixo da Movimento PF (conta 390003).

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { TransferenciaPage, ATALHOS, ETAPAS, TIPO_TRANSACAO } = require('../../pages/TransferenciaPage');
const { consultarContaAtiva } = require('../../flows/contaFlow');
const { massas, DADOS_TRANSFERENCIA, obterContatoTransferencia } = require('../../data/massas');
const { formatarValorCampo, formatarDocumento, formatarDataHoje } = require('../../utils/valores');

const massa = massas[DADOS_TRANSFERENCIA.massa];
const contato = obterContatoTransferencia(DADOS_TRANSFERENCIA.massa, DADOS_TRANSFERENCIA.destino);

test(
  'CT40 - Exibindo o assistente de transferência até a confirmação, sem enviar',
  { tag: ['@regressao'] },
  async ({ abrirSessao }) => {
    let transferencia;

    await test.step('Dado que abro a Transferência na aba "Para Pagoal STG"', async () => {
      const { page } = await abrirSessao({ massa: DADOS_TRANSFERENCIA.massa });
      await checarMassa(`conta ativa de ${DADOS_TRANSFERENCIA.massa} = ${massa.conta}`, async () => {
        expect((await consultarContaAtiva(page)).conta).toBe(massa.conta);
      });
      transferencia = new TransferenciaPage(page);
      await transferencia.abrir();
    });

    await test.step('Então vejo os atalhos e as 3 etapas do assistente', async () => {
      expect(await transferencia.listarAtalhos()).toEqual(ATALHOS);
      expect(await transferencia.lerAbas()).toEqual(Object.values(ETAPAS));
    });

    await test.step('E o contato fixo aparece em "Contas cadastradas" com agência e conta', async () => {
      await checarMassa(`contato "${contato.nome}" (conta ${contato.conta}) em ${DADOS_TRANSFERENCIA.massa}`, async () => {
        expect(await transferencia.listarContatos()).toContainEqual({
          nome: contato.nome,
          agencia: contato.agencia,
          conta: contato.conta,
          documento: contato.documento,
        });
      });
    });

    await test.step('Quando seleciono o contato', async () => {
      await transferencia.selecionarContato(contato);
    });

    await test.step('Então a etapa do valor mostra o destino com a conta certa', async () => {
      expect(await transferencia.lerDestinoEtapaValor()).toEqual({
        nome: contato.nome,
        agencia: contato.agencia,
        conta: contato.conta,
        documento: contato.documento,
      });
    });

    await test.step(`Quando digito ${formatarValorCampo(DADOS_TRANSFERENCIA.valorSimulado)} e avanço`, async () => {
      await transferencia.preencherValor(DADOS_TRANSFERENCIA.valorSimulado);
      await transferencia.avancarParaConfirmacao();
    });

    await test.step('Então a confirmação mostra tipo, valor, data, origem e destino', async () => {
      const resumo = await transferencia.lerConfirmacao();
      expect(resumo).toMatchObject({
        tipo: TIPO_TRANSACAO,
        valor: formatarValorCampo(DADOS_TRANSFERENCIA.valorSimulado),
        data: formatarDataHoje(),
      });
      expect(resumo.origem).toEqual({
        Nome: massa.nomeExibido,
        'CPF/CNPJ': formatarDocumento(massa.cnpj),
        Instituição: DADOS_TRANSFERENCIA.instituicao,
        Agência: '****',
        Conta: '******',
      });
      expect(resumo.destino).toEqual({
        Nome: contato.nome,
        'CPF/CNPJ': contato.documentoConfirmacao,
        Instituição: DADOS_TRANSFERENCIA.instituicao,
      });
    });

    await test.step('E a confirmação não tem campo de descrição', async () => {
      expect(await transferencia.contarCamposConfirmacao()).toBe(0);
    });

    await test.step('Quando clico em "Confirmar"', async () => {
      await transferencia.abrirPin();
    });

    await test.step('Então o modal do PIN abre com "Confirmar" desabilitado e eu cancelo', async () => {
      expect(await transferencia.verificarConfirmarPinHabilitado()).toBe(false);
      await transferencia.cancelarPin();
    });

    await test.step('E nenhuma transferência foi enviada nem contato cadastrado', async () => {
      expect(transferencia.verificarEnvioSolicitado()).toBe(false);
      expect(transferencia.verificarContatoGravado()).toBe(false);
    });
  }
);

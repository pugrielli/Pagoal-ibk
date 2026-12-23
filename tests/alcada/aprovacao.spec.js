// tests/alcada/aprovacao.spec.js
// Aprovação de transações: abas e lista (só leitura, Escrow PJ) e o ciclo de uma pendência
// criada pelo próprio teste na Escrow PF2 (alçada 1): detalhe, desistir no PIN e reprovar.
//
// CRIA PIX REAL (centavos) na Escrow PF2 e REPROVA: o Pix não é executado, nenhum dinheiro
// sai. Toda pendência criada é reprovada no fim (limpeza), mesmo se o teste falhar.
// A Escrow PF2 tem pendências reais de terceiros: o voto é sempre pelo id devolvido pelo
// próprio envio, e a trava de voto (fixtures/guard.js) confere o valor na tela.

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { AprovacaoPage, ABAS, AVISO_LISTA_VAZIA, SITUACAO, URL_LISTA } = require('../../pages/AprovacaoPage');
const { criarPixPendente, reprovarPendencia, limparPendencia } = require('../../flows/aprovacaoFlow');
const { consultarSaldo, consultarContaAtiva } = require('../../flows/contaFlow');
const { massas, DADOS_APROVACAO, obterContatoPix } = require('../../data/massas');
const { formatarValor, mascararDocumento, converterParaCentavos } = require('../../utils/valores');

const origem = DADOS_APROVACAO.massaComAlcada;
const destino = DADOS_APROVACAO.destinoPix;

/** Abre uma sessão e confere se a conta ativa é a do catálogo. */
async function entrar(abrirSessao, chaveMassa) {
  const { page } = await abrirSessao({ massa: chaveMassa });
  await checarMassa(`conta ativa de ${chaveMassa} = ${massas[chaveMassa].conta}`, async () => {
    expect((await consultarContaAtiva(page)).conta).toBe(massas[chaveMassa].conta);
  });
  return page;
}

/** Nova transação do teste (valor com centavos únicos, descrição com o marcador da execução). */
function novaTransacao(execucao) {
  return execucao.novaTransacao({ texto: DADOS_APROVACAO.textoDescricao, reais: DADOS_APROVACAO.reais, tipo: 'pix' });
}

// ------------------------------------------------------------ lista (só leitura)

test.describe('Aprovação · lista', () => {
  test('CT24 - Exibindo as abas de aprovação', { tag: ['@regressao'] }, async ({ abrirSessao }) => {
    let aprovacao;
    await test.step(`Dado que abro a Aprovação da ${DADOS_APROVACAO.massaSemPendencias}`, async () => {
      aprovacao = new AprovacaoPage(await entrar(abrirSessao, DADOS_APROVACAO.massaSemPendencias));
      await aprovacao.abrirLista();
    });
    await test.step(`Então vejo as abas ${Object.values(ABAS).join(', ')}`, async () => {
      expect(await aprovacao.lerAbas()).toEqual(Object.values(ABAS));
    });
    await test.step('E "Pendentes de aprovação" vem selecionada', async () => {
      expect(await aprovacao.lerAbaSelecionada()).toBe(ABAS.pendentes);
    });
    for (const aba of Object.keys(ABAS)) {
      await test.step(`Quando clico em "${ABAS[aba]}", então ela fica selecionada`, async () => {
        await aprovacao.selecionarAba(aba);
        expect(await aprovacao.lerAbaSelecionada()).toBe(ABAS[aba]);
      });
    }
  });

  test('CT25 - Exibindo lista vazia em todas as abas quando não há transações', { tag: ['@regressao'] }, async ({ abrirSessao }) => {
    let aprovacao;
    await test.step(`Dado que a ${DADOS_APROVACAO.massaSemPendencias} (alçada 0) não tem transações em aprovação`, async () => {
      aprovacao = new AprovacaoPage(await entrar(abrirSessao, DADOS_APROVACAO.massaSemPendencias));
      await aprovacao.abrirLista();
    });
    for (const aba of Object.keys(ABAS)) {
      await test.step(`Então "${ABAS[aba]}" mostra "${AVISO_LISTA_VAZIA[aba].titulo}"`, async () => {
        await aprovacao.selecionarAba(aba);
        const lista = await aprovacao.lerLista();
        await checarMassa(`aba "${ABAS[aba]}" da ${DADOS_APROVACAO.massaSemPendencias} vazia`, async () => {
          expect(lista.vazia).toBe(true);
        });
        expect(lista.aviso).toEqual(AVISO_LISTA_VAZIA[aba]);
      });
    }
  });
});

// ------------------------------------------------------------ pendência criada pelo teste

test.describe('Aprovação · pendência do teste', () => {
  // Mesma conta com alçada: em série (CLAUDE.md, paralelismo).
  test.describe.configure({ mode: 'serial' });

  test('CT26 - Exibindo o detalhe de um Pix pendente criado pelo teste', { tag: ['@alcada'] }, async ({ abrirSessao, execucao }) => {
    test.setTimeout(4 * 60_000);
    const transacao = novaTransacao(execucao);
    const contato = obterContatoPix(origem, destino);
    let page;
    let aprovacao;
    let id;
    try {
      await test.step(`Dado que a ${origem} (alçada ${massas[origem].alcada}) envia R$ ${formatarValor(transacao.valor)} por Pix para a ${destino}`, async () => {
        page = await entrar(abrirSessao, origem);
        ({ id } = await criarPixPendente({ page, origem, destino, transacao }));
        aprovacao = new AprovacaoPage(page);
        await aprovacao.aguardarDetalhe(id);
      });
      await test.step(`Então o detalhe mostra "${SITUACAO.pendente}" e "Falta ${massas[origem].alcada} de ${massas[origem].alcada} aprovações"`, async () => {
        expect((await aprovacao.lerSituacao()).situacao).toBe(SITUACAO.pendente);
        expect(await aprovacao.lerStatus()).toEqual({ faltam: massas[origem].alcada, total: massas[origem].alcada });
      });
      await test.step('E mostra valor, solicitante, favorecido, documento mascarado e conta de destino', async () => {
        const detalhe = await aprovacao.lerDetalhe();
        expect(detalhe.Valor).toBe(`R$ ${formatarValor(transacao.valor)}`);
        expect(detalhe.Solicitante).toBe(massas[origem].nomeExibido);
        expect(detalhe.Favorecido.toLowerCase()).toBe(contato.nomeDestino.toLowerCase());
        expect(detalhe.CNPJ).toBe(mascararDocumento(massas[destino].cnpj));
        expect(detalhe['Tipo de transação']).toBe('PIX');
        expect(detalhe['Agência']).toBe(massas[destino].agencia);
        expect(detalhe['Instituição']).toBe(DADOS_APROVACAO.instituicaoDestino);
        expect(detalhe.Conta).toBe(massas[destino].conta);
      });
      await test.step('E os botões "Reprovar" e "Aprovar" estão habilitados', async () => {
        expect(await aprovacao.lerBotoesVoto()).toEqual({ reprovar: 'habilitado', aprovar: 'habilitado' });
      });
    } finally {
      await test.step('E ao final a pendência do teste é reprovada (limpeza)', async () => {
        const limpeza = await limparPendencia({ page, massa: origem, id, transacao, execucao });
        expect(['reprovada', 'sem pendência']).toContain(limpeza);
      });
    }
  });

  test('CT27 - Reprovando um Pix pendente criado pelo teste', { tag: ['@alcada'] }, async ({ abrirSessao, execucao }) => {
    test.setTimeout(5 * 60_000);
    const transacao = novaTransacao(execucao);
    const valorTexto = `R$ ${formatarValor(transacao.valor)}`;
    let page;
    let aprovacao;
    let id;
    let saldoAntes;
    try {
      await test.step(`Dado que a ${origem} tem um Pix pendente de ${valorTexto} criado pelo teste`, async () => {
        page = await entrar(abrirSessao, origem);
        saldoAntes = await consultarSaldo(page);
        ({ id } = await criarPixPendente({ page, origem, destino, transacao }));
        aprovacao = new AprovacaoPage(page);
      });
      await test.step('Quando reprovo a pendência com o PIN', async () => {
        const { voto } = await reprovarPendencia({ page, massa: origem, id, transacao, execucao });
        expect(voto.status).toBe(200);
      });
      await test.step('Então o IBK volta para a lista de aprovação', async () => {
        await expect.poll(() => aprovacao.lerCaminho(), { timeout: 15_000 }).toBe(URL_LISTA);
      });
      await test.step(`E o detalhe mostra "${SITUACAO.reprovado}", sem aprovações e sem botões de voto`, async () => {
        await aprovacao.abrirDetalhe(id);
        expect(await aprovacao.lerSituacao()).toEqual({ situacao: SITUACAO.reprovado, progresso: 'Nenhuma aprovação' });
        expect(await aprovacao.lerBotoesVoto()).toEqual({ reprovar: 'ausente', aprovar: 'ausente' });
      });
      await test.step(`E a aba "${ABAS.reprovados}" lista o Pix de ${valorTexto}`, async () => {
        await aprovacao.abrirLista();
        await aprovacao.selecionarAba('reprovados');
        const linhas = await aprovacao.procurarLinhas(valorTexto);
        expect(linhas.length).toBeGreaterThan(0);
        expect(linhas[0]).toContain(SITUACAO.reprovado);
      });
      await test.step(`E o saldo da ${origem} não mudou (o Pix não foi executado)`, async () => {
        expect(converterParaCentavos(await consultarSaldo(page))).toBe(converterParaCentavos(saldoAntes));
      });
    } finally {
      await test.step('E ao final nenhuma pendência do teste fica aberta (limpeza)', async () => {
        const limpeza = await limparPendencia({ page, massa: origem, id, transacao, execucao });
        expect(['já decidida', 'reprovada', 'sem pendência']).toContain(limpeza);
      });
    }
  });

  test('CT28 - Desistindo da reprovação no PIN sem alterar a pendência', { tag: ['@alcada'] }, async ({ abrirSessao, execucao }) => {
    test.setTimeout(4 * 60_000);
    const transacao = novaTransacao(execucao);
    let page;
    let aprovacao;
    let id;
    try {
      await test.step(`Dado que a ${origem} tem um Pix pendente de R$ ${formatarValor(transacao.valor)} criado pelo teste`, async () => {
        page = await entrar(abrirSessao, origem);
        ({ id } = await criarPixPendente({ page, origem, destino, transacao }));
        aprovacao = new AprovacaoPage(page);
        await aprovacao.aguardarDetalhe(id);
      });
      await test.step('Quando clico em "Reprovar" e cancelo no PIN', async () => {
        await aprovacao.desistirDeReprovar();
      });
      await test.step(`Então, ao reabrir o detalhe, a transação continua "${SITUACAO.pendente}" com os botões de voto`, async () => {
        await aprovacao.abrirDetalhe(id);
        expect((await aprovacao.lerSituacao()).situacao).toBe(SITUACAO.pendente);
        expect(await aprovacao.lerStatus()).toEqual({ faltam: massas[origem].alcada, total: massas[origem].alcada });
        expect(await aprovacao.lerBotoesVoto()).toEqual({ reprovar: 'habilitado', aprovar: 'habilitado' });
      });
    } finally {
      await test.step('E ao final a pendência do teste é reprovada (limpeza)', async () => {
        const limpeza = await limparPendencia({ page, massa: origem, id, transacao, execucao });
        expect(['reprovada', 'sem pendência']).toContain(limpeza);
      });
    }
  });
});

// pages/AprovacaoPage.js
// Aprovação de transações: a lista (/aprovacao, 4 abas) e o detalhe de uma transação
// (/aprovacao/detalhe-aprovacao/<id>). Conferido em HML em 16/12/2026 (Escrow PJ e Escrow PF2).
//
// Lista: abas "Pendentes de aprovação", "Aprovados", "Reprovados" e "Agendados". Cada aba
// é uma tabela MUI DataGrid (10 por página) ou, vazia, um aviso "Você não possui transações ...".
// A lista NÃO mostra a descrição: nunca votar a partir dela (a Escrow PF2 tem pendências
// reais de terceiros). Daqui só se LÊ.
//
// Detalhe: "Sobre a transação" (Valor, Solicitante, Favorecido, CNPJ/CPF, Tipo, Agência,
// Instituição, Conta), situação ("Aprovação Pendente", "Reprovado"...), progresso
// ("Falta N de M aprovações" / "Nenhuma aprovação") e os botões Reprovar/Aprovar (somem
// depois que a transação é decidida). A DESCRIÇÃO NÃO APARECE: a trava de voto confere o
// valor (aceitarSoValor) e só se chega aqui pelo id devolvido pelo PRÓPRIO envio.
//
// Aprovar e Reprovar abrem o mesmo modal "PIN" (teclado numérico); o voto é
// POST /v2/transaction/<id>/transaction-approvals com type APPROVE ou REPROVE. Depois de
// reprovar, o IBK volta para a lista.
//
// Sem expect (padrão do projeto).

const { digitarPinTeclado, escaparRegex } = require('../utils/componentes');
const { aguardarVisivel, aguardarOculto, aguardarHabilitado, aguardarUrl, aguardarCondicao } = require('../utils/espera');
const { normalizarEspacos, limparTexto } = require('../utils/valores');

const URL_LISTA = '/aprovacao';

const ABAS = {
  pendentes: 'Pendentes de aprovação',
  aprovados: 'Aprovados',
  reprovados: 'Reprovados',
  agendados: 'Agendados',
};

// Aviso de cada aba quando não há transações.
const AVISO_LISTA_VAZIA = {
  pendentes: { titulo: 'Você não possui transações pendentes', descricao: 'Quando houver pagamentos esperando aprovação, eles aparecem aqui.' },
  aprovados: { titulo: 'Você não possui transações aprovadas', descricao: 'Quando houver pagamentos aprovados, eles aparecem aqui.' },
  reprovados: { titulo: 'Você não possui transações reprovadas', descricao: 'Quando houver pagamentos reprovados, eles aparecem aqui.' },
  agendados: { titulo: 'Você não possui transações agendadas', descricao: 'Quando houver pagamentos agendados, eles aparecem aqui.' },
};

// Situações do detalhe.
const SITUACAO = { pendente: 'Aprovação Pendente', reprovado: 'Reprovado' };

const ROTULOS_DETALHE = [
  'Valor',
  'Solicitante',
  'Solicitado em',
  'Favorecido',
  'CNPJ',
  'CPF',
  'Tipo de transação',
  'Agência',
  'Instituição',
  'Conta',
];

class AprovacaoPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // ---------------- lista
    this.abas = page.getByRole('tab');
    this.painelAtivo = page.locator('[role="tabpanel"]').filter({ visible: true });
    this.linhasLista = this.painelAtivo.locator('.MuiDataGrid-row');
    this.cabecalhoLista = this.painelAtivo.locator('.MuiDataGrid-columnHeaders');
    this.rodapeLista = this.painelAtivo.locator('.MuiDataGrid-footerContainer');
    this.avisoListaVazia = this.painelAtivo.locator('.status-alert');
    this.tituloListaVazia = this.avisoListaVazia.locator('.status-alert__title');
    this.descricaoListaVazia = this.avisoListaVazia.locator('.status-alert__description');

    // ---------------- detalhe
    this.tituloSobre = page.getByText('Sobre a transação', { exact: true });
    // Bloco com os dados da transação: é o escopo conferido pela trava de voto.
    this.blocoDetalhe = this.tituloSobre.locator('xpath=ancestor::*[.//*[normalize-space()="Favorecido"]][1]');
    this.textoSituacao = page.locator('.approved-detail__status .status-badge__text').first();
    this.textoProgresso = page.locator('.approved-detail__status .approved__progress').first();
    this.textoStatus = page.getByText(/Falta \d+ de \d+ aprovaç/).first();
    this.botaoAprovar = page.getByRole('button', { name: 'Aprovar', exact: true });
    this.botaoReprovar = page.getByRole('button', { name: 'Reprovar', exact: true });
    this.modalPin = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'PIN', exact: true }) });
    this.botaoConfirmarPin = this.modalPin.getByRole('button', { name: 'Confirmar', exact: true });
    this.botaoCancelarPin = this.modalPin.getByRole('button', { name: 'Cancelar', exact: true });
  }

  /** Caminho da URL atual, sem a barra do fim. */
  lerCaminho() {
    return new URL(this.page.url()).pathname.replace(/(.)\/$/, '$1');
  }

  // ------------------------------------------------------------ lista

  async abrirLista() {
    const carregou = this.esperarCargaLista();
    await this.page.goto(URL_LISTA);
    await carregou;
    await this.aguardarLista();
  }

  /** Nomes das abas, na ordem da tela. */
  async lerAbas() {
    await aguardarVisivel(this.abas.first(), 'Abas da Aprovação não apareceram', 30_000);
    return (await this.abas.allInnerTexts()).map((t) => t.trim());
  }

  /** Nome da aba selecionada. */
  async lerAbaSelecionada() {
    return limparTexto(await this.page.getByRole('tab', { selected: true }).innerText());
  }

  /**
   * Abre a aba e espera a lista dela carregar.
   * @param {keyof typeof ABAS} aba
   */
  async selecionarAba(aba) {
    const nome = ABAS[aba];
    if (!nome) throw new Error(`Aba desconhecida: "${aba}". Válidas: ${Object.keys(ABAS).join(', ')}`);
    // Clicar na aba já selecionada não consulta de novo: só espera a lista.
    if ((await this.lerAbaSelecionada()) === nome) return this.aguardarLista();
    const carregou = this.esperarCargaLista();
    await this.page.getByRole('tab', { name: nome, exact: true }).click();
    await carregou;
    await aguardarCondicao(async () => (await this.lerAbaSelecionada()) === nome, `Aba "${nome}" não ficou selecionada`);
    await this.aguardarLista();
  }

  /** Promessa da próxima consulta da lista (GET internal-transaction); não falha se não vier. */
  esperarCargaLista() {
    return this.page
      .waitForResponse((r) => r.url().includes('/transaction/internal-transaction') && r.request().method() === 'GET', {
        timeout: 30_000,
      })
      .catch(() => null);
  }

  /** Espera a aba mostrar linhas ou o aviso de lista vazia. */
  async aguardarLista() {
    await aguardarCondicao(
      async () => (await this.linhasLista.count()) > 0 || (await this.avisoListaVazia.isVisible()),
      'A lista da Aprovação não carregou (nem linhas, nem aviso de lista vazia)',
      30_000
    );
  }

  /**
   * Situação da aba aberta.
   * @returns {Promise<{ vazia: boolean, aviso: { titulo: string, descricao: string }|null,
   *   colunas: string[], linhas: number, total: number|null }>}
   *   total: "1–10 de N" do rodapé (null se a lista está vazia).
   */
  async lerLista() {
    await this.aguardarLista();
    if (await this.avisoListaVazia.isVisible()) {
      return {
        vazia: true,
        aviso: {
          titulo: limparTexto(await this.tituloListaVazia.innerText()),
          descricao: limparTexto(await this.descricaoListaVazia.innerText()),
        },
        colunas: [],
        linhas: 0,
        total: null,
      };
    }
    const colunas = (await this.cabecalhoLista.first().innerText()).split('\n').map((t) => t.trim()).filter(Boolean);
    const rodape = limparTexto(await this.rodapeLista.first().innerText().catch(() => ''));
    const total = (rodape.match(/de\s+(\d+)/) || [])[1];
    return { vazia: false, aviso: null, colunas, linhas: await this.linhasLista.count(), total: total ? Number(total) : null };
  }

  /** Textos das linhas da página atual da aba que contêm o texto (ex.: "R$ 0,85"). Só leitura. */
  async procurarLinhas(texto) {
    const textos = await this.linhasLista.filter({ hasText: texto }).allInnerTexts();
    return textos.map(limparTexto);
  }

  // ------------------------------------------------------------ detalhe

  async abrirDetalhe(id) {
    await this.page.goto(`/aprovacao/detalhe-aprovacao/${id}`);
    await this.aguardarDetalhe(id);
  }

  async aguardarDetalhe(id) {
    if (id) {
      await aguardarUrl(this.page, new RegExp(`/aprovacao/detalhe-aprovacao/${escaparRegex(id)}`), 'Não abriu o detalhe da aprovação');
    }
    await aguardarVisivel(this.tituloSobre, 'Detalhe da aprovação não carregou', 30_000);
  }

  /** "Falta N de M aprovações" -> { faltam: N, total: M } */
  async lerStatus() {
    const m = (await this.textoStatus.innerText()).match(/Falta (\d+) de (\d+)/);
    if (!m) throw new Error('Não consegui ler o status "Falta N de M aprovações"');
    return { faltam: Number(m[1]), total: Number(m[2]) };
  }

  /** Situação e progresso do detalhe, ex.: { situacao: 'Reprovado', progresso: 'Nenhuma aprovação' }. */
  async lerSituacao() {
    await aguardarVisivel(this.textoSituacao, 'Situação da transação não apareceu no detalhe');
    return {
      situacao: limparTexto(await this.textoSituacao.innerText()),
      progresso: limparTexto(await this.textoProgresso.innerText()),
    };
  }

  /** Estado dos botões de voto: 'habilitado', 'desabilitado' ou 'ausente'. */
  async lerBotoesVoto() {
    const estado = async (botao) =>
      (await botao.isVisible()) ? ((await botao.isEnabled()) ? 'habilitado' : 'desabilitado') : 'ausente';
    return { reprovar: await estado(this.botaoReprovar), aprovar: await estado(this.botaoAprovar) };
  }

  /** Dados do bloco "Sobre a transação" (rótulo -> valor, como na tela). */
  async lerDetalhe() {
    // O IBK usa espaço não separável ("R$\u00a00,24"): normaliza para espaço comum.
    const linhas = (await this.blocoDetalhe.innerText())
      .split('\n')
      .map((l) => normalizarEspacos(l).trim())
      .filter(Boolean);
    const dados = {};
    for (const rotulo of ROTULOS_DETALHE) {
      const i = linhas.indexOf(rotulo);
      if (i >= 0) dados[rotulo] = linhas[i + 1];
    }
    return dados;
  }

  /** Clica em "Reprovar" e fecha o modal do PIN com "Cancelar", sem votar. */
  async desistirDeReprovar() {
    await this.botaoReprovar.click();
    await aguardarVisivel(this.modalPin, 'Modal do PIN da reprovação não abriu');
    await this.botaoCancelarPin.click();
    await aguardarOculto(this.modalPin, 'Modal do PIN não fechou com "Cancelar"');
  }

  /**
   * Aprova a transação aberta (trava de voto: só se o detalhe for o da transação do teste).
   * @param {{ execucao: object, transacao: object, pin: string }} dados
   * @returns {Promise<{ status: number, corpo: object|null }>} resposta do voto (o teste confere)
   */
  async aprovar(dados) {
    return this.votar(this.botaoAprovar, dados);
  }

  /**
   * Reprova a transação aberta (trava de voto: só se o detalhe for o da transação do teste).
   * Depois do voto o IBK volta para a lista da Aprovação.
   * @param {{ execucao: object, transacao: object, pin: string }} dados
   * @returns {Promise<{ status: number, corpo: object|null }>}
   */
  async reprovar(dados) {
    return this.votar(this.botaoReprovar, dados);
  }

  async votar(botao, { execucao, transacao, pin }) {
    await execucao.autorizarVoto(this.page, transacao, { escopo: this.blocoDetalhe, aceitarSoValor: true });
    try {
      await botao.click();
      await aguardarVisivel(this.modalPin, 'Modal do PIN do voto não abriu');
      await digitarPinTeclado(this.modalPin, pin);
      await aguardarHabilitado(this.botaoConfirmarPin, 'Botão "Confirmar" do PIN não habilitou');
      const resposta = this.page.waitForResponse(
        (r) => /\/transaction-approvals$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST',
        { timeout: 30_000 }
      );
      await this.botaoConfirmarPin.click();
      const r = await resposta;
      return { status: r.status(), corpo: await r.json().catch(() => null) };
    } finally {
      execucao.revogarVoto(this.page);
    }
  }
}

module.exports = { AprovacaoPage, ABAS, AVISO_LISTA_VAZIA, SITUACAO, URL_LISTA };

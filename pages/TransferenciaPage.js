// pages/TransferenciaPage.js
// Transferência (/transferencia). Seletores conferidos em HML em 23/12/2026 (Escrow PJ,
// Escrow PF2 e Movimento PF).
//
// Estrutura da tela:
//  - Atalhos (cartões no topo): "Pix" (selecionado ao abrir; é o mesmo assistente da Área Pix),
//    "Para Pagoal STG" (transferência entre contas PaGoal, o que esta página cobre) e "Limites".
//  - Assistente em abas (Ant Design): "1. Quem vai receber" -> "2. Qual o valor" -> "3. Confirmação".
//  - Etapa 1 ("Para Pagoal STG"): busca "Busque por nome, CPF ou CNPJ" e a lista "Contas
//    cadastradas" (nome do titular, agência, conta e documento). "Transferir para outra conta"
//    abre o modal "Novo dado bancário" (CPF ou CNPJ e "Cadastrar"). Cadastrar GRAVA um contato
//    (POST /favored-contact, transactionType "p2p") e o IBK ESCOLHE A CONTA sozinho (BUG-09).
//  - Etapa 2: campo de valor com máscara "R$0,00" (digitar só os dígitos), saldo e o destino
//    escolhido (nome, agência e conta).
//  - Etapa 3: resumo (tipo "Transferência entre contas", valor, data, origem, destino).
//    NÃO tem campo de descrição e o destino NÃO mostra agência/conta.
//  - "Confirmar" abre o modal "PIN" (teclado numérico). Só o PIN confirmado ENVIA.
//  - Depois: comprovante (/inicio/detalhes/<id>) ou, se a conta tem alçada, detalhe da
//    aprovação (/aprovacao/detalhe-aprovacao/<id>): aguardarResultado().
//
// Sem expect (padrão do projeto): os métodos esperam a tela com utils/espera.js e
// lançam Error; quem confere valores é o teste.

const { digitarPinTeclado } = require('../utils/componentes');
const { aguardarVisivel, aguardarOculto, aguardarCondicao, aguardarHabilitado, aguardarUrl } = require('../utils/espera');
const { validarValor, formatarValorCampo, normalizarEspacos, limparTexto } = require('../utils/valores');

const ATALHOS = ['Pix', 'Para Pagoal STG', 'Limites'];

const ETAPAS = {
  destinatario: '1. Quem vai receber',
  valor: '2. Qual o valor',
  confirmacao: '3. Confirmação',
};

// Tipo da transação como a etapa "3. Confirmação" mostra.
const TIPO_TRANSACAO = 'Transferência entre contas';

class TransferenciaPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this._envioSolicitado = false;
    this._contatoGravado = false;
    page.on('request', (r) => {
      if (r.method() !== 'POST') return;
      const caminho = new URL(r.url()).pathname;
      if (/\/transaction\//.test(caminho) && !/transaction-approvals$/.test(caminho)) this._envioSolicitado = true;
      if (/\/favored-contact$/.test(caminho)) this._contatoGravado = true;
    });

    this.abaSelecionada = page.getByRole('tab', { selected: true });
    this.textoComprovante = page.getByText('Comprovante da transação', { exact: true });

    // Etapa 1
    this.campoBuscaContato = page.getByPlaceholder('Busque por nome, CPF ou CNPJ');
    this.itensContato = page.locator('.contact-list-item__contacts__list');
    this.botaoNovoContato = page.getByRole('button', { name: 'Transferir para outra conta' });

    // Navegação
    this.botaoVoltar = page.getByRole('button', { name: 'Voltar', exact: true });
    this.botaoAvancar = page.getByRole('button', { name: 'Avançar', exact: true });
    this.botaoConfirmar = page.getByRole('button', { name: 'Confirmar', exact: true });

    // Etapa 2 (o painel da etapa 1 continua no DOM, escondido: procurar só dentro do painel)
    this.painelValor = page.getByRole('tabpanel', { name: ETAPAS.valor });
    this.campoValor = this.painelValor.getByRole('textbox');

    // Etapa 3
    this.painelConfirmacao = page.getByRole('tabpanel', { name: ETAPAS.confirmacao });

    // Modal do PIN (título "PIN"), aberto por "Confirmar" da etapa 3. Só o PIN confirmado envia.
    this.modalPin = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'PIN', exact: true }) });
    this.botaoConfirmarPin = this.modalPin.getByRole('button', { name: 'Confirmar', exact: true });
    this.botaoCancelarPin = this.modalPin.getByRole('button', { name: 'Cancelar', exact: true });
  }

  /** Abre /transferencia já na aba "Para Pagoal STG", com a lista de contatos carregada. */
  async abrir() {
    // A lista de contatos chega depois da tela (GET /favored-contact).
    const lista = this.page
      .waitForResponse((r) => /\/favored-contact(\?|$)/.test(r.url()) && r.request().method() === 'GET', { timeout: 45_000 })
      .catch(() => null);
    await this.page.goto('/transferencia');
    await aguardarVisivel(this.obterAtalho('Para Pagoal STG'), 'Tela de Transferência não carregou', 30_000);
    if (!(await lista)) throw new Error('Lista de contatos da Transferência (GET /favored-contact) não carregou');
    await this.abrirAtalho('Para Pagoal STG');
  }

  // ------------------------------------------------------------ atalhos e abas

  /** @param {'Pix'|'Para Pagoal STG'|'Limites'} nome */
  obterAtalho(nome) {
    if (!ATALHOS.includes(nome)) throw new Error(`Atalho de Transferência desconhecido: "${nome}"`);
    // O cartão quebra o texto em linhas ("Para Pagoal" / "STG"): compara sem as quebras.
    const padrao = new RegExp(`^\\s*${nome.replace(/ /g, '\\s+')}\\s*$`);
    return this.page.locator('[role="presentation"]').filter({ hasText: padrao }).first();
  }

  async abrirAtalho(nome) {
    await this.obterAtalho(nome).click();
    if (nome === 'Para Pagoal STG') {
      await aguardarVisivel(this.campoBuscaContato, 'A aba "Para Pagoal STG" não abriu (busca por nome, CPF ou CNPJ)');
    }
  }

  /** Atalhos visíveis, na ordem de ATALHOS. */
  async listarAtalhos() {
    const visiveis = [];
    for (const nome of ATALHOS) if (await this.obterAtalho(nome).isVisible()) visiveis.push(nome);
    return visiveis;
  }

  /** Nomes das abas do assistente visíveis. */
  async lerAbas() {
    return (await this.page.getByRole('tab').filter({ visible: true }).allInnerTexts()).map((t) => t.trim());
  }

  /** @param {keyof typeof ETAPAS} etapa */
  obterAba(etapa) {
    return this.page.getByRole('tab', { name: ETAPAS[etapa], exact: true });
  }

  /** @param {keyof typeof ETAPAS} etapa */
  async aguardarEtapa(etapa) {
    await aguardarCondicao(
      async () => (await this.obterAba(etapa).getAttribute('aria-selected')) === 'true',
      `Transferência não chegou na etapa "${ETAPAS[etapa]}"`
    );
  }

  // ------------------------------------------------------------ etapa 1

  /**
   * Contatos de "Contas cadastradas": [{ nome, agencia, conta, documento }].
   * Item na tela: "Fernanda Carolina Mendes / • Agência: 1 • Conta: 390003 / • 463.628.080-61".
   */
  async listarContatos() {
    await aguardarVisivel(this.itensContato.first(), 'Lista "Contas cadastradas" não apareceu');
    return (await this.itensContato.allInnerTexts()).map((texto) => {
      const t = limparTexto(texto);
      const m = t.match(/^(.*?)\s*•\s*Agência:\s*(\S+)\s*•\s*Conta:\s*(\S+)\s*•\s*(\S+)$/);
      if (!m) throw new Error(`Contato com formato inesperado: "${t}"`);
      return { nome: m[1], agencia: m[2], conta: m[3], documento: m[4] };
    });
  }

  /** Item da lista pelo nome do titular E pela conta (o mesmo CPF pode ter mais de uma conta). */
  obterItemContato({ nome, conta }) {
    return this.itensContato
      .filter({ hasText: nome })
      .filter({ hasText: new RegExp(`Conta:\\s*${conta}(\\D|$)`) });
  }

  /**
   * Busca e seleciona um contato já cadastrado (vai para a etapa 2).
   * Contato ausente = massa corrompida (os contatos fixos estão em data/massas.js).
   * @param {{ nome: string, conta: string }} contato
   */
  async selecionarContato(contato) {
    await this.campoBuscaContato.fill(contato.nome);
    const item = this.obterItemContato(contato);
    await aguardarVisivel(item.first(), `Contato "${contato.nome}" (conta ${contato.conta}) não encontrado na conta`, 5_000);
    if ((await item.count()) > 1) throw new Error(`Mais de um contato "${contato.nome}" com a conta ${contato.conta}`);
    await item.click();
    await this.aguardarEtapa('valor');
  }

  // ------------------------------------------------------------ etapa 2

  /** Digita o valor (respeita o teto do projeto) e espera a máscara mostrar o valor. */
  async preencherValor(valor) {
    const v = validarValor(valor);
    await this.campoValor.click();
    await this.campoValor.press('Control+A');
    await this.campoValor.press('Backspace');
    await this.campoValor.pressSequentially(String(Math.round(v * 100)), { delay: 50 });
    const esperado = formatarValorCampo(v);
    await aguardarCondicao(
      async () => normalizarEspacos(await this.campoValor.inputValue()) === esperado,
      `Campo de valor não mostrou ${esperado}`
    );
  }

  /** Destino escolhido, como a etapa 2 mostra: { nome, agencia, conta, documento }. */
  async lerDestinoEtapaValor() {
    await this.aguardarEtapa('valor');
    const linhas = (await this.painelValor.innerText()).split('\n').map(limparTexto).filter(Boolean);
    const i = linhas.indexOf('Quem vai receber');
    if (i < 0) throw new Error('Etapa 2 sem o bloco "Quem vai receber"');
    const conta = (linhas[i + 2] || '').match(/Agência:\s*(\S+)\s*•\s*Conta:\s*(\S+)/);
    if (!conta) throw new Error(`Etapa 2 sem agência/conta do destino: "${linhas[i + 2]}"`);
    return { nome: linhas[i + 1], agencia: conta[1], conta: conta[2], documento: (linhas[i + 3] || '').replace(/^•\s*/, '') };
  }

  async avancarParaConfirmacao() {
    await this.botaoAvancar.click();
    await this.aguardarEtapa('confirmacao');
  }

  // ------------------------------------------------------------ etapa 3

  /**
   * Lê o resumo da Confirmação.
   * @returns {Promise<{ tipo: string, valor: string, data: string,
   *   origem: Record<string,string>, destino: Record<string,string> }>}
   *   origem/destino com as chaves como na tela: "Nome", "CPF/CNPJ", "Instituição", "Agência", "Conta".
   */
  async lerConfirmacao() {
    await this.aguardarEtapa('confirmacao');
    const linhas = (await this.painelConfirmacao.innerText()).split('\n').map(limparTexto).filter(Boolean);
    const depois = (rotulo) => linhas[linhas.indexOf(rotulo) + 1];
    const resumo = {
      tipo: depois('Tipo da transação'),
      valor: depois('Valor'),
      data: depois('Data da transação'),
      origem: {},
      destino: {},
    };
    let secao = null;
    for (const linha of linhas) {
      if (linha === 'Origem') secao = resumo.origem;
      else if (linha === 'Destino') secao = resumo.destino;
      else if (secao) {
        const m = linha.match(/^([^:]+):\s*(.*)$/);
        if (m) secao[m[1].trim()] = m[2].trim();
      }
    }
    return resumo;
  }

  /** A Confirmação tem algum campo de texto (ex.: descrição)? (conferido: não tem) */
  async contarCamposConfirmacao() {
    return this.painelConfirmacao.locator('input:not([type="hidden"])').count();
  }

  // ------------------------------------------------------------ PIN (envio)

  /** "Confirmar" da etapa 3: só abre o modal do PIN (não envia nada). */
  async abrirPin() {
    await this.botaoConfirmar.click();
    await aguardarVisivel(this.modalPin, 'Modal do PIN da transferência não abriu');
  }

  /** "Confirmar" do modal do PIN está habilitado? (fica desabilitado até digitar o PIN) */
  async verificarConfirmarPinHabilitado() {
    return this.botaoConfirmarPin.isEnabled();
  }

  /** Fecha o modal do PIN sem enviar. */
  async cancelarPin() {
    await this.botaoCancelarPin.click();
    await aguardarOculto(this.modalPin, 'Modal do PIN não fechou');
  }

  /**
   * ENVIA a transferência: digita o PIN e confirma. O PIN vem do catálogo (.env); não logar.
   * @param {string} pin
   */
  async enviarComPin(pin) {
    await digitarPinTeclado(this.modalPin, pin);
    await aguardarHabilitado(this.botaoConfirmarPin, 'Botão "Confirmar" do PIN não habilitou');
    await this.botaoConfirmarPin.click();
  }

  /**
   * Depois do PIN, o IBK vai para o comprovante (/inicio/detalhes/<id>) ou, se a conta
   * tem alçada, para o detalhe da aprovação (/aprovacao/detalhe-aprovacao/<id>).
   * @returns {Promise<{ situacao: 'executado'|'pendente', id: string }>}
   */
  async aguardarResultado() {
    const destinos = /\/(inicio\/detalhes|aprovacao\/detalhe-aprovacao)\/([\w-]+)/;
    await aguardarUrl(this.page, destinos, 'Transferência não foi concluída (nem comprovante, nem pendência de aprovação)', 30_000);
    const [, tela, id] = this.page.url().match(destinos);
    if (tela === 'inicio/detalhes') {
      await aguardarVisivel(this.textoComprovante, 'Comprovante da transferência não apareceu');
      return { situacao: 'executado', id };
    }
    return { situacao: 'pendente', id };
  }

  /** O teste chegou a pedir o envio de uma transação nesta página? */
  verificarEnvioSolicitado() {
    return this._envioSolicitado;
  }

  /** O teste chegou a gravar um contato (POST /favored-contact)? */
  verificarContatoGravado() {
    return this._contatoGravado;
  }
}

module.exports = { TransferenciaPage, ATALHOS, ETAPAS, TIPO_TRANSACAO };

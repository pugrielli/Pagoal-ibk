// pages/HomePage.js
// Área logada: menu lateral, barra superior (saldo, conta ativa, cartão de perfil,
// breadcrumb) e a Home (/inicio). Seletores conferidos em HML em 16/12/2026
// (Escrow PJ, Escrow PF2 e Movimento PF). O menu e a barra superior existem em todas
// as telas logadas, então outros Page Objects podem reaproveitar.
// Sem expect (padrão do projeto).

const { obterPorTestId } = require('../utils/componentes');
const { aguardarVisivel, aguardarOculto, aguardarCondicao, aguardarUrl } = require('../utils/espera');
const { converterMoedaParaNumero, limparTexto } = require('../utils/valores');

// Itens do menu lateral: testid do IBK, rótulo, URL e título da tela (último item do
// breadcrumb). A presença de cada item depende do tipo de conta e das permissões.
const MENU = {
  inicio: { testid: 'home_HOME_click', texto: 'Início', url: '/inicio', titulo: 'Início' },
  aprovacao: { testid: 'home_APPROVED_click', texto: 'Aprovação', url: '/aprovacao', titulo: 'Aprovação de transações' },
  pix: { testid: 'home_PIX_click', texto: 'Pix', url: '/pix', titulo: 'Pix' },
  transferir: { testid: 'home_TRANSFERS_click', texto: 'Transferir', url: '/transferencia', titulo: 'Transferência' },
  extrato: { testid: 'home_EXTRACT_click', texto: 'Extrato', url: '/extrato', titulo: 'Extrato' },
  contasAPagar: { testid: 'home_PAYABLE_click', texto: 'Contas a Pagar', url: '/contas-a-pagar', titulo: 'Contas a pagar' },
  contasAReceber: { testid: 'home_RECEIVABLE_click', texto: 'Contas a Receber', url: '/contas-a-receber', titulo: 'Contas a receber' },
  perfil: { testid: 'home_PROFILE_click', texto: 'Perfil', url: '/minha-conta', titulo: 'Perfil' },
};

// Atalhos "Ações rápidas" da Home -> tela que abrem.
const ACOES_RAPIDAS = {
  Pix: { url: '/pix', titulo: 'Pix' },
  Transferir: { url: '/transferencia', titulo: 'Transferência' },
  Pagar: { url: '/inicio/pagar', titulo: 'Pagamentos' },
  Receber: { url: '/inicio/receber', titulo: 'Receber' },
  Aprovação: { url: '/aprovacao', titulo: 'Aprovação de transações' },
};

const SALDO_MASCARADO = '•';

class HomePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Menu lateral
    this.menuLateral = page.locator('.panel-sidebar__menu');
    this.botaoSair = page.locator('.panel-sidebar-menu__items__logout');

    // Barra superior
    this.itensBreadcrumb = page.locator('.panel-content-breadcrumb__menu__item__link');
    this.textoSaldoBarra = page.locator('.balance-card-small__amount');
    this.botaoOlhoSaldoBarra = page.locator('.balance-card-small__toggle__button');
    this.botaoContaAtiva = page.locator('.user-dropdown__trigger');
    this.textoNomeContaAtiva = page.locator('.user-dropdown__trigger__name');
    this.textoDadosContaAtiva = page.locator('.user-dropdown__trigger__meta__item');

    // Cartão de perfil (popover aberto pela conta ativa)
    this.cartaoPerfil = page.locator('.user-dropdown__content');
    this.textoNomeCartao = this.cartaoPerfil.locator('.user-dropdown__content__top__user__name');
    this.textoDocumentoCartao = this.cartaoPerfil.locator('.user-dropdown__content__top__user__document');
    this.textoDadosCartao = this.cartaoPerfil.locator('.user-dropdown__content__top__data');
    this.botaoCopiarDadosConta = this.cartaoPerfil.locator('.user-dropdown__content__top__data__meta__item__actions__item');
    this.itensMenuCartao = this.cartaoPerfil.locator('.user-dropdown__content__menu__item');

    // Conteúdo da Home
    this.areaPrincipal = page.locator('.home__container-left');
    this.textoSaudacao = page.locator('.home__container-left__greeting');
    this.textoSaldo = page.locator('.balance-card__meta__amount__text');
    // O olho só aparece depois que o saldo carrega (antes há um spinner da Ant).
    // Os dois olhos (Home e barra) mostram/ocultam os dois saldos juntos.
    this.botaoOlhoSaldo = page.locator('.balance-card__title__toggle__button');
    this.linkExtratoDoSaldo = page.locator('.balance-card__meta__link a');
    this.cartaoAgendados = page.locator('.scheduled-payments-card__wrapper');
    this.tituloAcoesRapidas = page.getByRole('heading', { name: 'Ações rápidas' });
    // Só aparece quando há pagamentos esperando o voto do usuário.
    this.textoTarefasPendentes = this.areaPrincipal.getByText(/\d+ pagamento\(s\) para aprovar/);
  }

  async abrir() {
    await this.page.goto('/inicio');
    await this.aguardarCarregar();
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.textoSaudacao, 'Home não carregou (sessão expirada ou deslogada?)', 30_000);
  }

  /** Texto da saudação ("Olá, <nome>"). */
  async lerSaudacao() {
    return limparTexto(await this.textoSaudacao.innerText());
  }

  /** Título da tela atual (último item do breadcrumb da barra superior). */
  async lerTituloTela() {
    await aguardarVisivel(this.itensBreadcrumb.last(), 'Breadcrumb da tela não apareceu');
    return limparTexto(await this.itensBreadcrumb.last().innerText());
  }

  /** Caminho da URL atual, sem a barra do fim (ex.: "/pix/" -> "/pix"). */
  lerCaminho() {
    return new URL(this.page.url()).pathname.replace(/(.)\/$/, '$1');
  }

  // ------------------------------------------------------------ menu lateral

  /** @param {keyof typeof MENU} item */
  obterItemMenu(item) {
    const def = MENU[item];
    if (!def) throw new Error(`Item de menu desconhecido: "${item}". Válidos: ${Object.keys(MENU).join(', ')}`);
    return obterPorTestId(this.page, def.testid);
  }

  /**
   * Clica no item do menu e espera a tela abrir.
   * @param {keyof typeof MENU} item
   * @returns {Promise<{ caminho: string, titulo: string }>}
   */
  async irPara(item) {
    await this.obterItemMenu(item).click();
    await aguardarUrl(this.page, `**${MENU[item].url}**`, `Menu "${MENU[item].texto}" não abriu a tela`);
    return { caminho: this.lerCaminho(), titulo: await this.aguardarTitulo(MENU[item].titulo) };
  }

  /** Itens do menu visíveis para o usuário (chaves de MENU), na ordem do menu. */
  async listarMenusVisiveis() {
    await aguardarVisivel(this.menuLateral, 'Menu lateral não apareceu');
    const visiveis = [];
    for (const [chave, def] of Object.entries(MENU)) {
      if (await obterPorTestId(this.page, def.testid).isVisible()) visiveis.push(chave);
    }
    return visiveis;
  }

  /** Espera o breadcrumb mostrar o título esperado (a troca de tela não é instantânea) e devolve o título lido. */
  async aguardarTitulo(esperado) {
    await aguardarCondicao(
      async () => (await this.itensBreadcrumb.last().innerText().catch(() => '')).trim() === esperado,
      `Título da tela não virou "${esperado}"`
    ).catch(() => {});
    return this.lerTituloTela();
  }

  // ------------------------------------------------------------ conta ativa e cartão de perfil

  /**
   * Conta ativa conforme a barra superior.
   * @returns {Promise<{ nome: string, agencia: string, conta: string, tipo: string }>}
   *   tipo: selo ao lado da conta (ex.: "ESCROW"); vazio se não houver selo.
   */
  async lerContaAtiva() {
    const nome = (await this.textoNomeContaAtiva.innerText()).trim();
    const dados = (await this.textoDadosContaAtiva.allInnerTexts()).join(' ');
    const agencia = (dados.match(/Ag[êe]ncia\.?\s*(\d+)/i) || [])[1] || '';
    const conta = (dados.match(/Conta\.?\s*([\d-]+)/i) || [])[1] || '';
    const textoTodo = await this.botaoContaAtiva.innerText();
    const tipo = textoTodo.replace(nome, '').replace(/Ag[êe]ncia\.?\s*\d+/i, '').replace(/Conta\.?\s*[\d-]+/i, '').trim();
    return { nome, agencia, conta, tipo };
  }

  /** Abre o cartão de perfil (nome, documento, agência/conta, Perfil, Sair). Não troca conta. */
  async abrirCartaoPerfil() {
    await this.botaoContaAtiva.click();
    await aguardarVisivel(this.cartaoPerfil, 'Cartão de perfil não abriu');
  }

  async fecharCartaoPerfil() {
    await this.page.keyboard.press('Escape');
    await aguardarOculto(this.cartaoPerfil, 'Cartão de perfil não fechou');
  }

  /**
   * Dados do cartão de perfil (abre o cartão se estiver fechado).
   * @returns {Promise<{ nome: string, documento: string, agencia: string, conta: string, opcoes: string[] }>}
   */
  async lerCartaoPerfil() {
    if (!(await this.cartaoPerfil.isVisible())) await this.abrirCartaoPerfil();
    const dados = limparTexto(await this.textoDadosCartao.innerText());
    return {
      nome: limparTexto(await this.textoNomeCartao.innerText()),
      documento: limparTexto(await this.textoDocumentoCartao.innerText()),
      agencia: (dados.match(/Ag[êe]ncia\s*(\d+)/i) || [])[1] || '',
      conta: (dados.match(/Conta\s*([\d-]+)/i) || [])[1] || '',
      opcoes: (await this.itensMenuCartao.allInnerTexts()).map((t) => t.trim()).filter(Boolean),
    };
  }

  /** Clica em "copiar" no cartão de perfil e devolve o texto copiado para a área de transferência. */
  async copiarDadosConta() {
    await this.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    if (!(await this.cartaoPerfil.isVisible())) await this.abrirCartaoPerfil();
    await this.page.evaluate(() => navigator.clipboard.writeText(''));
    await this.botaoCopiarDadosConta.first().click();
    let copiado = '';
    await aguardarCondicao(async () => {
      copiado = await this.page.evaluate(() => navigator.clipboard.readText());
      return copiado !== '';
    }, 'Nada foi copiado pelo botão do cartão de perfil');
    return limparTexto(copiado);
  }

  /** Abre a tela de Perfil pela opção "Perfil" do cartão. */
  async abrirPerfilPeloCartao() {
    if (!(await this.cartaoPerfil.isVisible())) await this.abrirCartaoPerfil();
    await this.itensMenuCartao.filter({ hasText: 'Perfil' }).click();
    await aguardarUrl(this.page, `**${MENU.perfil.url}**`, 'A opção "Perfil" do cartão não abriu a tela de Perfil');
    return { caminho: this.lerCaminho(), titulo: await this.aguardarTitulo(MENU.perfil.titulo) };
  }

  // ------------------------------------------------------------ saldo

  /** Espera o saldo carregar (o olho só aparece depois do spinner). */
  async aguardarSaldoCarregado() {
    await aguardarVisivel(this.botaoOlhoSaldo, 'Saldo não terminou de carregar', 30_000);
  }

  /** Textos do saldo como aparecem na Home e na barra superior (ex.: "R$ ••••" ou "R$ 10,00"). */
  async lerSaldosExibidos() {
    return {
      home: limparTexto(await this.textoSaldo.innerText()),
      barra: limparTexto(await this.textoSaldoBarra.innerText()),
    };
  }

  /** O saldo da Home está mascarado ("R$ ••••")? */
  async verificarSaldoMascarado() {
    return (await this.textoSaldo.innerText()).includes(SALDO_MASCARADO);
  }

  /**
   * Clica no olho (da Home ou da barra superior) e espera o saldo trocar de estado.
   * @param {'home'|'barra'} onde
   * @returns {Promise<{ home: string, barra: string }>} saldos exibidos depois do clique
   */
  async alternarSaldo(onde = 'home') {
    await this.aguardarSaldoCarregado();
    const estavaMascarado = await this.verificarSaldoMascarado();
    await (onde === 'barra' ? this.botaoOlhoSaldoBarra : this.botaoOlhoSaldo).click();
    await aguardarCondicao(
      async () => (await this.verificarSaldoMascarado()) !== estavaMascarado,
      `O olho (${onde}) não ${estavaMascarado ? 'mostrou' : 'ocultou'} o saldo`
    );
    return this.lerSaldosExibidos();
  }

  /** Mostra o saldo do cartão da Home (vem mascarado "R$ ••••"). */
  async mostrarSaldo() {
    await this.aguardarSaldoCarregado();
    if (await this.verificarSaldoMascarado()) await this.alternarSaldo('home');
  }

  /** Saldo da Home em número (ex.: 1234.56). Mostra o saldo se estiver mascarado. */
  async lerSaldo() {
    await this.mostrarSaldo();
    return converterMoedaParaNumero(await this.textoSaldo.innerText());
  }

  /** Abre o Extrato pelo link do cartão de saldo. */
  async abrirExtratoPeloSaldo() {
    await this.linkExtratoDoSaldo.click();
    await aguardarUrl(this.page, `**${MENU.extrato.url}**`, 'O link "Extrato" do cartão de saldo não abriu o Extrato');
    return { caminho: this.lerCaminho(), titulo: await this.aguardarTitulo(MENU.extrato.titulo) };
  }

  // ------------------------------------------------------------ cartões e ações rápidas

  /** @param {keyof typeof ACOES_RAPIDAS} nome */
  obterAcaoRapida(nome) {
    if (!ACOES_RAPIDAS[nome]) throw new Error(`Ação rápida desconhecida: "${nome}"`);
    return this.areaPrincipal.getByText(nome, { exact: true }).filter({ visible: true }).last();
  }

  /** Ações rápidas visíveis, na ordem de ACOES_RAPIDAS. */
  async listarAcoesRapidas() {
    await aguardarVisivel(this.tituloAcoesRapidas, 'Bloco "Ações rápidas" não apareceu');
    const visiveis = [];
    for (const nome of Object.keys(ACOES_RAPIDAS)) {
      if (await this.obterAcaoRapida(nome).isVisible()) visiveis.push(nome);
    }
    return visiveis;
  }

  /**
   * Clica na ação rápida e espera a tela abrir.
   * @param {keyof typeof ACOES_RAPIDAS} nome
   * @returns {Promise<{ caminho: string, titulo: string }>}
   */
  async abrirAcaoRapida(nome) {
    await this.obterAcaoRapida(nome).click();
    const def = ACOES_RAPIDAS[nome];
    await aguardarUrl(this.page, `**${def.url}**`, `Ação rápida "${nome}" não abriu a tela`);
    return { caminho: this.lerCaminho(), titulo: await this.aguardarTitulo(def.titulo) };
  }

  async contarAgendados() {
    const texto = await this.cartaoAgendados.innerText();
    const n = texto.match(/(\d+)\s*pagamento/);
    return n ? Number(n[1]) : NaN;
  }

  /** Quantidade no cartão "Tarefas pendentes" ("N pagamento(s) para aprovar"); 0 se o cartão não aparece. */
  async contarTarefasPendentes() {
    // O cartão só entra depois que a Home termina de carregar (tela com logo por cima e
    // saldo girando). Sem pendências ele nunca aparece: daí a espera curta.
    await this.aguardarSaldoCarregado();
    const apareceu = await aguardarVisivel(this.textoTarefasPendentes, '', 8_000).then(
      () => true,
      () => false
    );
    if (!apareceu) return 0;
    return Number((await this.textoTarefasPendentes.innerText()).match(/(\d+)/)[1]);
  }

  /** Abre a Aprovação pelo cartão "Tarefas pendentes". Só navega: não abre nem vota em pendência. */
  async abrirTarefasPendentes() {
    await this.textoTarefasPendentes.click();
    await aguardarUrl(this.page, `**${MENU.aprovacao.url}**`, 'O cartão "Tarefas pendentes" não abriu a Aprovação');
    return { caminho: this.lerCaminho(), titulo: await this.aguardarTitulo(MENU.aprovacao.titulo) };
  }

  async sair() {
    await this.botaoSair.click();
  }
}

module.exports = { HomePage, MENU, ACOES_RAPIDAS };

// pages/PixPage.js
// Área Pix (/pix). Seletores conferidos em HML em 16/12/2026 (Escrow PJ).
//
// Estrutura da tela:
//  - Atalhos (Mantine): Transferir, Agência e conta, Pix copia e cola, Receber,
//    Limites Pix, Minhas chaves.
//  - Assistente em abas (Ant Design): "1. Quem vai receber" -> "2. Qual o valor" -> "3. Confirmação".
//  - Etapa 1: busca de contato favorecido ou "Transferir para outra conta", que abre
//    o modal "Novo dado bancário" (apelido + tipo de chave + chave -> "Cadastrar").
//    "Cadastrar" GRAVA um contato favorecido na conta (POST /favored-contact) e já
//    seleciona o contato, pulando para a etapa 2. ATENÇÃO: se a conta já tem um
//    contato com a mesma chave, o IBK NÃO cria outro (mantém o apelido antigo).
//  - Etapa 2: um campo de valor com máscara "R$0,00" (digitar só os dígitos).
//  - Etapa 3: resumo (tipo, valor, data, origem, destino) + descrição (máx. 50
//    caracteres) + "Confirmar". Até aqui nada é gravado: as etapas só fazem leitura.
//
//  - "Confirmar" abre o modal "Confirmação de Segurança" (teclado de PIN). Só o PIN
//    confirmado ENVIA (POST /v2/transaction/pix-transfer): enviarComPin().
//  - Depois: comprovante (/inicio/detalhes/<id>) ou, se a conta tem alçada, detalhe
//    da aprovação (/aprovacao/detalhe-aprovacao/<id>): aguardarResultado().
//
// Sem expect (padrão do projeto): os métodos esperam a tela com utils/espera.js e
// lançam Error; quem confere valores é o teste.

const { obterCampoMui, selecionarAnt, digitarPinTeclado } = require('../utils/componentes');
const { aguardarVisivel, aguardarOculto, aguardarCondicao, aguardarHabilitado, aguardarUrl } = require('../utils/espera');
const { validarValor, formatarValorCampo, normalizarEspacos, limparTexto } = require('../utils/valores');

const DESCRICAO_MAX = 50;

// Tipo de chave em data/massas.js -> texto da opção no IBK.
const TIPOS_CHAVE = {
  CPF_CNPJ: 'CPF/CNPJ',
  EMAIL: 'E-mail',
  CELULAR: 'Celular',
  ALEATORIA: 'Chave aleatória',
  AGENCIA_CONTA: 'Agência e conta',
};

const ATALHOS = ['Transferir', 'Agência e conta', 'Pix copia e cola', 'Receber', 'Limites Pix', 'Minhas chaves'];

// O que cada atalho mostra (conferido em HML em 16/12/2026). Todos trocam o painel da
// própria /pix (a URL não muda); "Agência e conta" abre o modal de cadastro.
const PAINEIS_ATALHO = {
  'Agência e conta': { texto: 'Preencha abaixo os dados bancários do beneficiário', abas: null },
  'Pix copia e cola': {
    texto: 'Insira o código do Pix copia e cola para realizar o pagamento.',
    abas: ['1. Pix copia e cola', '2. Valor', '3. Confirmação'],
  },
  Receber: { texto: 'Qual valor você deseja receber?', abas: ['Valor', 'Descrição', 'QRcode Pix'] },
  'Limites Pix': { texto: 'Você pode controlar os valores máximos para os períodos do dia e transações por aqui', abas: null },
  'Minhas chaves': { texto: 'Gerencie suas chaves para receber transferências pelo Pix.', abas: null },
};

// Períodos da tela "Limites Pix".
const PERIODOS_LIMITE = ['Período diurno: (06h-20h)', 'Período noturno: (20h-06h)', 'Período mensal'];

// Nome do tipo de chave como "Minhas chaves" mostra -> tipo em data/massas.js.
const TIPOS_CHAVE_LISTA = { 'Chave aleatória': 'ALEATORIA', 'CPF/CNPJ': 'CPF_CNPJ', 'E-mail': 'EMAIL', Celular: 'CELULAR' };

const ETAPAS = {
  destinatario: '1. Quem vai receber',
  valor: '2. Qual o valor',
  confirmacao: '3. Confirmação',
};

class PixPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this._envioSolicitado = false;
    this._contatoGravado = false;
    page.on('request', (r) => {
      if (r.method() !== 'POST') return;
      if (r.url().includes('/transaction/pix-transfer')) this._envioSolicitado = true;
      if (/\/favored-contact(\?|$)/.test(r.url())) this._contatoGravado = true;
    });

    this.areaConteudo = page.locator('.panel-content');
    this.itensContato = page.locator('.contact-list-item__contacts__list');
    this.botaoContinuar = page.getByRole('button', { name: 'Continuar', exact: true });
    this.botoesEditarLimite = page.getByRole('button', { name: 'Editar limite', exact: true });
    this.botaoRegistrarChave = page.getByRole('button', { name: /Registrar nova chave/ });
    this.camposValorReceber = page.locator('.value-requested__currency-mask-input input, input.value-requested__currency-mask-input');

    this.tituloPagina = page.getByText('Área Pix', { exact: true });
    this.listaAbas = page.getByRole('tablist');
    this.abaSelecionada = page.getByRole('tab', { selected: true });
    this.textoComprovante = page.getByText('Comprovante da transação', { exact: true });

    // Etapa 1: quem vai receber
    this.campoBuscaContato = page.getByPlaceholder('Busque por nome');
    this.mensagemSemContatos = page.getByText('Nenhum contato encontrado', { exact: true });
    this.botaoNovoContato = page.getByRole('button', { name: 'Transferir para outra conta' });

    // Modal "Novo dado bancário" (Ant Design + campos MUI)
    this.modalNovoContato = page.locator('.new-contact-modal');
    this.tituloModalNovoContato = this.modalNovoContato.getByText('Novo dado bancário', { exact: true });
    this.campoApelido = obterCampoMui(this.modalNovoContato, 'Apelido do contato');
    this.seletorTipoChave = this.modalNovoContato.locator('.ant-select').first();
    this.campoChave = obterCampoMui(this.modalNovoContato, 'Chave Pix');
    this.botaoCadastrarContato = this.modalNovoContato.getByRole('button', { name: 'Cadastrar' });
    this.botaoFecharModal = this.modalNovoContato.getByRole('button', { name: 'Close' });

    // Navegação do assistente (etapas 2 e 3)
    this.botaoVoltar = page.getByRole('button', { name: 'Voltar', exact: true });
    this.botaoAvancar = page.getByRole('button', { name: 'Avançar', exact: true });
    this.botaoConfirmar = page.getByRole('button', { name: 'Confirmar', exact: true });

    // Etapa 2: o campo de busca da etapa 1 continua no DOM (escondido), por isso
    // o campo de valor é procurado só dentro do painel da aba.
    this.painelValor = page.getByRole('tabpanel', { name: ETAPAS.valor });
    this.campoValor = this.painelValor.getByRole('textbox');

    // Etapa 3
    this.painelConfirmacao = page.getByRole('tabpanel', { name: ETAPAS.confirmacao });
    this.campoData = this.painelConfirmacao.getByRole('textbox', { name: 'Data da transação' });
    this.botaoEscolherData = this.painelConfirmacao.getByRole('button', { name: 'Escolher data' });
    this.campoDescricao = this.painelConfirmacao.locator('input.ant-input');

    // Modal do PIN (Mantine), aberto por "Confirmar" da etapa 3. Só o PIN confirmado envia.
    this.modalPin = page.getByRole('dialog').filter({ hasText: 'Confirmação de Segurança' });
    this.campoPin = this.modalPin.locator('input[type="password"]');
    this.botaoConfirmarPin = this.modalPin.getByRole('button', { name: 'Confirmar', exact: true });
    this.botaoCancelarPin = this.modalPin.getByRole('button', { name: 'Cancelar', exact: true });
  }

  async abrir() {
    // A lista de contatos chega depois da tela (GET /favored-contact). Buscar antes
    // dela dá "Nenhum contato encontrado" falso.
    const lista = this.page
      .waitForResponse((r) => /\/favored-contact(\?|$)/.test(r.url()) && r.request().method() === 'GET', { timeout: 45_000 })
      .catch(() => null);
    await this.page.goto('/pix');
    await this.aguardarCarregar();
    if (!(await lista)) throw new Error('Lista de contatos do Pix (GET /favored-contact) não carregou');
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.tituloPagina, 'Área Pix não carregou', 30_000);
    await aguardarVisivel(this.obterAba('destinatario'), 'Assistente do Pix não carregou');
  }

  // ------------------------------------------------------------ atalhos e abas

  /** @param {'Transferir'|'Agência e conta'|'Pix copia e cola'|'Receber'|'Limites Pix'|'Minhas chaves'} nome */
  obterAtalho(nome) {
    if (!ATALHOS.includes(nome)) throw new Error(`Atalho Pix desconhecido: "${nome}"`);
    return this.page
      .locator('[role="presentation"]')
      .filter({ has: this.page.getByText(nome, { exact: true }) });
  }

  /** @param {keyof typeof ETAPAS} etapa */
  obterAba(etapa) {
    return this.page.getByRole('tab', { name: ETAPAS[etapa], exact: true });
  }

  /** Chave da etapa selecionada no assistente ('destinatario' | 'valor' | 'confirmacao'). */
  async lerEtapaAtual() {
    const texto = (await this.abaSelecionada.innerText()).trim();
    const achada = Object.entries(ETAPAS).find(([, t]) => t === texto);
    if (!achada) throw new Error(`Etapa do Pix desconhecida: "${texto}"`);
    return achada[0];
  }

  // ------------------------------------------------------------ etapa 1

  async buscarContato(nome) {
    await this.campoBuscaContato.fill(nome);
  }

  async abrirNovoContato() {
    await this.botaoNovoContato.click();
    await aguardarVisivel(this.tituloModalNovoContato, 'Modal "Novo dado bancário" não abriu');
  }

  /**
   * Preenche o modal "Novo dado bancário" SEM cadastrar.
   * @param {{ apelido: string, tipoChave: keyof typeof TIPOS_CHAVE, chave: string }} dados
   */
  async preencherNovoContato({ apelido, tipoChave, chave }) {
    const opcao = TIPOS_CHAVE[tipoChave];
    if (!opcao) throw new Error(`Tipo de chave desconhecido: "${tipoChave}". Válidos: ${Object.keys(TIPOS_CHAVE).join(', ')}`);
    await this.campoApelido.fill(apelido);
    await selecionarAnt(this.page, this.seletorTipoChave, opcao);
    await this.campoChave.fill(chave);
  }

  async fecharNovoContato() {
    await this.botaoFecharModal.click();
    await aguardarOculto(this.modalNovoContato, 'Modal "Novo dado bancário" não fechou');
  }

  /** Item da lista "Contas cadastradas" pelo apelido exato. */
  obterItemContato(apelido) {
    return this.page.getByText(apelido, { exact: true });
  }

  /**
   * Busca um contato já cadastrado e o seleciona (vai para a etapa 2).
   * Contato ausente = massa corrompida (os contatos fixos estão em data/massas.js).
   */
  async selecionarContato(apelido) {
    await this.buscarContato(apelido);
    const item = this.obterItemContato(apelido);
    await aguardarVisivel(item, `Contato favorecido "${apelido}" não encontrado na conta`, 5_000);
    await item.click();
    await this.aguardarEtapa('valor');
  }

  /** @param {keyof typeof ETAPAS} etapa */
  async aguardarEtapa(etapa) {
    await aguardarCondicao(
      async () => (await this.obterAba(etapa).getAttribute('aria-selected')) === 'true',
      `Pix não chegou na etapa "${ETAPAS[etapa]}"`
    );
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

  async avancarParaConfirmacao() {
    await this.botaoAvancar.click();
    await this.aguardarEtapa('confirmacao');
  }

  // ------------------------------------------------------------ etapa 3

  async preencherDescricao(texto) {
    if (texto.length > DESCRICAO_MAX) {
      throw new Error(`Descrição do Pix tem ${texto.length} caracteres; o IBK aceita no máximo ${DESCRICAO_MAX}: "${texto}"`);
    }
    await this.campoDescricao.fill(texto);
    await aguardarCondicao(async () => (await this.campoDescricao.inputValue()) === texto, 'Descrição não foi preenchida');
  }

  /**
   * Lê o resumo da Confirmação.
   * @returns {Promise<{ tipo: string, valor: string, data: string, descricao: string,
   *   origem: Record<string,string>, destino: Record<string,string> }>}
   *   origem/destino com as chaves como na tela: "Nome", "CPF/CNPJ", "Apelido", "Chave"...
   */
  async lerConfirmacao() {
    await this.aguardarEtapa('confirmacao');
    const linhas = (await this.painelConfirmacao.innerText())
      .split('\n')
      .map((l) => normalizarEspacos(l).trim())
      .filter(Boolean);
    const depois = (rotulo) => linhas[linhas.indexOf(rotulo) + 1];
    const resumo = {
      tipo: depois('Tipo da transação'),
      valor: depois('Valor'),
      data: await this.campoData.inputValue(),
      descricao: await this.campoDescricao.inputValue(),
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

  /**
   * Etapas 1 a 3 com um contato já cadastrado; para na Confirmação, ANTES de "Confirmar".
   * @param {{ apelido: string, valor: number, descricao?: string }} dados
   *   valor/descricao: use os de execucao.novaTransacao().
   */
  async prepararAteConfirmacao({ apelido, valor, descricao }) {
    await this.selecionarContato(apelido);
    await this.preencherValor(valor);
    await this.avancarParaConfirmacao();
    if (descricao) await this.preencherDescricao(descricao);
    return this.lerConfirmacao();
  }

  /**
   * Voltar do assistente: da etapa 3 vai para a 2 (mantém o valor); da 2 vai para a 1.
   * @returns {Promise<string>} etapa atual depois de voltar
   */
  async voltar() {
    const antes = await this.lerEtapaAtual();
    await this.botaoVoltar.click();
    await aguardarCondicao(async () => (await this.lerEtapaAtual()) !== antes, 'O "Voltar" do assistente não mudou de etapa');
    return this.lerEtapaAtual();
  }

  /**
   * Clica em "Avançar" na etapa 2 e devolve a etapa em que ficou (o IBK não avança com
   * valor zero e não mostra mensagem).
   */
  async tentarAvancar() {
    await this.botaoAvancar.click();
    await this.aguardarEtapa('confirmacao').catch(() => {});
    return this.lerEtapaAtual();
  }

  /** Valor atual do campo de valor da etapa 2, como na tela (ex.: "R$0,37"). */
  async lerValorDigitado() {
    return normalizarEspacos(await this.campoValor.inputValue());
  }

  /** Digita a descrição SEM o limite do projeto (para testar o limite do campo); devolve o que ficou. */
  async digitarDescricaoLivre(texto) {
    await this.campoDescricao.fill(texto);
    return this.campoDescricao.inputValue();
  }

  /** Limite de caracteres do campo de descrição (atributo maxlength). */
  async lerLimiteDescricao() {
    return Number(await this.campoDescricao.getAttribute('maxlength'));
  }

  // ------------------------------------------------------------ tela, contatos e cadastro

  /** Atalhos visíveis, na ordem de ATALHOS. */
  async listarAtalhos() {
    const visiveis = [];
    for (const nome of ATALHOS) if (await this.obterAtalho(nome).first().isVisible()) visiveis.push(nome);
    return visiveis;
  }

  /** Nomes das abas visíveis (assistente do Pix ou do painel aberto). */
  async lerAbas() {
    return (await this.page.getByRole('tab').filter({ visible: true }).allInnerTexts()).map((t) => t.trim());
  }

  /** Contatos da lista "Contas cadastradas": [{ apelido, chave }]. */
  async listarContatos() {
    await aguardarVisivel(this.itensContato.first(), 'Lista de contatos cadastrados não apareceu');
    const itens = [];
    for (const texto of await this.itensContato.allInnerTexts()) {
      const linhas = texto.split('\n').map((l) => l.trim()).filter(Boolean);
      const chave = (linhas.find((l) => l.startsWith('Chave:')) || '').replace('Chave:', '').trim();
      itens.push({ apelido: linhas[0], chave });
    }
    return itens;
  }

  /** A busca de contatos mostra "Nenhum contato encontrado"? */
  async verificarSemContatos() {
    return aguardarVisivel(this.mensagemSemContatos, '', 5_000).then(() => true, () => false);
  }

  /** Opções do seletor "tipo de chave" do modal de cadastro. */
  async lerTiposChave() {
    await this.seletorTipoChave.click();
    const opcoes = this.page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');
    await aguardarVisivel(opcoes.first(), 'Opções de tipo de chave não apareceram');
    const textos = (await opcoes.allInnerTexts()).map((t) => t.trim());
    await this.page.keyboard.press('Escape');
    return textos;
  }

  /** Tipo de chave selecionado no modal de cadastro. */
  async lerTipoChaveSelecionado() {
    return limparTexto(await this.seletorTipoChave.innerText());
  }

  async preencherApelido(apelido) {
    await this.campoApelido.fill(apelido);
  }

  /** "Cadastrar" do modal está habilitado? (nunca clica: cadastrar grava na conta) */
  async verificarCadastrarHabilitado() {
    return this.botaoCadastrarContato.isEnabled();
  }

  /** Texto da chave como o campo mostra (com a máscara do tipo, ex.: "111.111.111-11"). */
  async lerChaveDigitada() {
    return this.campoChave.inputValue();
  }

  /** Mensagens de erro visíveis no modal de cadastro. */
  async lerErrosNovoContato() {
    const erros = await this.modalNovoContato.locator('.Mui-error.MuiFormHelperText-root, .ant-form-item-explain-error').allInnerTexts();
    return erros.map(limparTexto).filter(Boolean);
  }

  /** O teste chegou a gravar um contato (POST /favored-contact)? */
  verificarContatoGravado() {
    return this._contatoGravado;
  }

  // ------------------------------------------------------------ atalhos

  /**
   * Clica no atalho e espera o painel dele (texto conhecido em PAINEIS_ATALHO).
   * @returns {Promise<{ caminho: string, abas: string[] }>}
   */
  async abrirAtalho(nome) {
    const painel = PAINEIS_ATALHO[nome];
    if (!painel) throw new Error(`Atalho sem painel mapeado: "${nome}". Mapeados: ${Object.keys(PAINEIS_ATALHO).join(', ')}`);
    await this.obterAtalho(nome).first().click();
    await aguardarVisivel(this.page.getByText(painel.texto, { exact: true }).first(), `O atalho "${nome}" não abriu o painel esperado`);
    return { caminho: new URL(this.page.url()).pathname, abas: painel.abas ? await this.lerAbas() : [] };
  }

  /** "Continuar" do painel aberto (Pix copia e cola, Receber) está habilitado? */
  async verificarContinuarHabilitado() {
    return this.botaoContinuar.filter({ visible: true }).first().isEnabled();
  }

  /**
   * Limites da tela "Limites Pix".
   * @returns {Promise<{ periodo: string, limites: { rotulo: string, valor: string }[] }[]>}
   */
  async lerLimites() {
    await aguardarVisivel(this.botoesEditarLimite.first(), 'Tela de limites não carregou');
    const linhas = (await this.areaConteudo.innerText()).split('\n').map((l) => limparTexto(l)).filter(Boolean);
    const periodos = [];
    let atual = null;
    for (const [i, linha] of linhas.entries()) {
      if (PERIODOS_LIMITE.includes(linha)) {
        atual = { periodo: linha, limites: [] };
        periodos.push(atual);
      } else if (atual && /^R\$ [\d.]+,\d{2}$/.test(linha)) {
        atual.limites.push({ rotulo: linhas[i - 1], valor: linha });
      }
    }
    return periodos;
  }

  async contarBotoesEditarLimite() {
    return this.botoesEditarLimite.count();
  }

  /**
   * Chaves da tela "Minhas chaves".
   * @returns {Promise<{ quantidade: number, maximo: number, chaves: { valor: string, tipo: string }[] }>}
   *   tipo: como em data/massas.js (ALEATORIA, CPF_CNPJ...).
   */
  async lerMinhasChaves() {
    await aguardarVisivel(this.botaoRegistrarChave, 'Tela "Minhas chaves" não carregou');
    // A lista chega depois do cabeçalho, e o contador começa em "0 / 20". Espera o contador
    // passar de zero com todas as chaves listadas; conta sem chave nenhuma fica em 0 (após 15 s).
    let lido = null;
    await aguardarCondicao(async () => {
      lido = await this.lerMinhasChavesAgora().catch(() => null);
      return !!lido && lido.quantidade > 0 && lido.chaves.length === lido.quantidade;
    }, '', 15_000).catch(() => {});
    if (!lido) throw new Error('Não consegui ler a tela "Minhas chaves"');
    return lido;
  }

  async lerMinhasChavesAgora() {
    const linhas = (await this.areaConteudo.innerText()).split('\n').map((l) => limparTexto(l)).filter(Boolean);
    const iContador = linhas.findIndex((l) => /^\d+ \/ \d+$/.test(l));
    if (iContador < 0) throw new Error('Contador de chaves ("N / M") não encontrado em "Minhas chaves"');
    const [quantidade, maximo] = linhas[iContador].split('/').map((n) => Number(n.trim()));
    const chaves = [];
    for (let i = iContador + 1; i < linhas.length - 1; i++) {
      const tipo = TIPOS_CHAVE_LISTA[linhas[i + 1]];
      if (tipo) {
        chaves.push({ valor: linhas[i], tipo });
        i++;
      }
    }
    return { quantidade, maximo, chaves };
  }

  // ------------------------------------------------------------ PIN (envio)

  /** "Confirmar" da etapa 3: só abre o modal do PIN (não envia nada). */
  async abrirPin() {
    await this.botaoConfirmar.click();
    await aguardarVisivel(this.modalPin, 'Modal "Confirmação de Segurança" não abriu');
  }

  /** "Confirmar" do modal do PIN está habilitado? (fica desabilitado até digitar o PIN) */
  async verificarConfirmarPinHabilitado() {
    return this.botaoConfirmarPin.isEnabled();
  }

  /** O teste chegou a pedir o envio de um Pix (POST /transaction/pix-transfer) nesta página? */
  verificarEnvioSolicitado() {
    return this._envioSolicitado;
  }

  /** Fecha o modal do PIN sem enviar. */
  async cancelarPin() {
    await this.botaoCancelarPin.click();
    await aguardarOculto(this.modalPin, 'Modal do PIN não fechou');
  }

  /**
   * ENVIA o Pix: digita o PIN e confirma. O PIN vem do catálogo (.env); não logar.
   * @param {string} pin
   */
  async enviarComPin(pin) {
    await digitarPinTeclado(this.modalPin, pin);
    await aguardarHabilitado(this.botaoConfirmarPin, 'Botão "Confirmar" do PIN não habilitou');
    await this.botaoConfirmarPin.click();
  }

  /**
   * Depois do PIN, o IBK vai para uma de duas telas:
   *  - conta sem alçada: comprovante em /inicio/detalhes/<id> (Pix executado);
   *  - conta com alçada: detalhe da aprovação em /aprovacao/detalhe-aprovacao/<id> (Pix pendente).
   * Falha (ex.: "Saldo insuficiente para transação") mostra um aviso rápido e mantém o modal.
   * @returns {Promise<{ situacao: 'executado'|'pendente', id: string }>}
   */
  async aguardarResultado() {
    const destinos = /\/(inicio\/detalhes|aprovacao\/detalhe-aprovacao)\/([\w-]+)/;
    await aguardarUrl(this.page, destinos, 'Pix não foi concluído (nem comprovante, nem pendência de aprovação)', 30_000);
    const [, tela, id] = this.page.url().match(destinos);
    if (tela === 'inicio/detalhes') {
      await aguardarVisivel(this.textoComprovante, 'Comprovante da transação não apareceu');
      return { situacao: 'executado', id };
    }
    return { situacao: 'pendente', id };
  }
}

module.exports = { PixPage, TIPOS_CHAVE, ATALHOS, ETAPAS, DESCRICAO_MAX, PAINEIS_ATALHO, PERIODOS_LIMITE };

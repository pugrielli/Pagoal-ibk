// pages/LoginPage.js
// Tela de login do IBK. ISOLADA de propósito: o login vai mudar na Fase 2
// (username -> CPF, seleção e troca de conta). Só este arquivo, flows/loginFlow.js
// e fixtures/auth.js devem conhecer o fluxo de login.
//
// Fluxo real (conferido em HML em 16/12/2026):
//   1. "/"              usuário (CPF/CNPJ, com máscara) + senha -> "Continuar" (Mantine).
//                       Credencial errada: modal "Encontramos um problema" ("Usuário ou senha
//                       incorretos", aviso de bloqueio) com "Recuperar senha" e "Tentar novamente".
//                       Links: "Esqueci minha senha" (/recuperar-senha), "Criar uma conta" (/tipo-de-conta).
//                       Usuário BLOQUEADO (mesmo com a senha certa): Keycloak 400 "Account disabled" e o
//                       mesmo modal com "Sua conta ou usuario estão bloqueados, favor entre em contato
//                       com o SAC" e só o botão "Fechar". Nenhum SMS é pedido.
//   2. "/solicitar-sms" só aparece se o dispositivo não é reconhecido.
//                       Ao abrir, o app chama POST /v2/device/register-device, que
//                       envia o SMS. O código SÓ pode ser digitado depois que essa
//                       chamada responde 200 (3 a 6 s). Antes disso, "Entrar" faz o app
//                       quebrar (erro React #31) e voltar ao login, sem mensagem.
//                       "Não recebeu? Aguarde N segundos" (60 s para reenviar).
//                       Código errado: aviso (Ant message, ~3 s) e volta para "/". Os erros SE ACUMULAM
//                       até um login certo: 1º "Código incorreto" (invalid_token), 2º "Token inválido.
//                       Última tentativa..." (last_token_attempt), 3º "Usuário bloqueado" (source_user_blocked).
//                       Novo register-device do mesmo usuário em < 60 s responde 400.
//   3. "/inicio"        área logada.
// Sem expect (padrão do projeto).

const { obterCampoMui } = require('../utils/componentes');
const { aguardarVisivel, aguardarOculto, aguardarHabilitado, aguardarUrl } = require('../utils/espera');

const TEMPO_ETAPA_MS = 30_000;
const URL_LOGIN = '/';
const URL_SMS = '/solicitar-sms';
const URL_LOGADO = '/inicio';

class LoginPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this._cadastroDispositivo = null;
    this._smsSolicitado = false;
    page.on('request', (r) => {
      if (r.url().includes('/device/register-device')) this._smsSolicitado = true;
    });

    // Etapa 1 (Mantine: label ligado ao input, getByLabel funciona).
    this.tituloEntrar = page.getByText('Entrar', { exact: true }).first();
    this.campoUsuario = page.getByLabel('CPF/CNPJ');
    this.campoSenha = page.getByLabel('Senha', { exact: true });
    this.botaoOlhoSenha = page.locator('button[class*="passwordButton"]');
    this.linkEsqueciSenha = page.getByText('Esqueci minha senha', { exact: true });
    this.botaoContinuar = page.getByRole('button', { name: 'Continuar', exact: true });
    this.botaoCriarConta = page.getByRole('button', { name: 'Criar uma conta', exact: true });

    // Modal "Encontramos um problema" (credencial inválida ou usuário bloqueado)
    this.modalErro = page.getByRole('dialog').filter({ hasText: 'Encontramos um problema' });
    this.botoesModalErro = this.modalErro.getByRole('button');
    this.botaoFecharErro = this.modalErro.getByRole('button', { name: 'Fechar', exact: true });
    this.botaoTentarNovamente = this.modalErro.getByRole('button', { name: 'Tentar novamente', exact: true });
    this.botaoRecuperarSenha = this.modalErro.getByRole('button', { name: 'Recuperar senha', exact: true });

    // Etapa 2 (MUI: label solto, por isso obterCampoMui).
    this.campoCodigoSms = obterCampoMui(page, 'Código');
    this.botaoEntrar = page.getByRole('button', { name: 'Entrar', exact: true });
    this.botaoCancelarSms = page.getByRole('button', { name: 'Cancelar', exact: true });
    this.textoReenvioSms = page.getByText(/Aguarde \d+ segundos?/);

    // Avisos de erro. "Código incorreto" (SMS) é uma mensagem do Ant Design (.ant-message-error)
    // que aparece ~2 s após "Entrar" e some ~3 s depois.
    this.mensagensErro = page.locator(
      '[role="alert"], .ant-message-error, .mantine-InputWrapper-error, .mantine-Notification-description, .MuiFormHelperText-root.Mui-error'
    );
  }

  // ------------------------------------------------------------ etapa 1

  async abrir() {
    await this.page.goto(URL_LOGIN);
    await this.aguardarCarregar();
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.campoUsuario, 'Tela de login não carregou', TEMPO_ETAPA_MS);
  }

  async preencherUsuario(usuario) {
    await this.campoUsuario.fill(usuario);
  }

  async preencherSenha(senha) {
    await this.campoSenha.fill(senha);
  }

  async preencherCredenciais(usuario, senha) {
    await this.preencherUsuario(usuario);
    await this.preencherSenha(senha);
  }

  /** Valores atuais dos campos (o usuário vem com a máscara do CPF/CNPJ). */
  async lerCampos() {
    return { usuario: await this.campoUsuario.inputValue(), senha: await this.campoSenha.inputValue() };
  }

  /** Alterna mostrar/ocultar a senha (ícone de olho). */
  async alternarVisibilidadeSenha() {
    await this.botaoOlhoSenha.click();
  }

  /** 'password' (oculta) ou 'text' (visível). */
  async lerTipoCampoSenha() {
    return this.campoSenha.getAttribute('type');
  }

  /**
   * Clica em "Continuar" e devolve a etapa seguinte.
   * Escuta o cadastro do dispositivo (envio do SMS) ANTES do clique: a chamada sai
   * logo que a tela de SMS abre. Use aguardarSmsEnviado() se a etapa for 'sms'.
   * @returns {Promise<'sms'|'erro'|'logado'>}
   */
  async continuar() {
    await aguardarHabilitado(this.botaoContinuar, 'Botão "Continuar" não habilitou');
    this._cadastroDispositivo = this.page
      .waitForResponse((r) => r.url().includes('/device/register-device'), { timeout: TEMPO_ETAPA_MS })
      .catch(() => null);
    await this.botaoContinuar.click();
    return this.aguardarProximaEtapa();
  }

  /**
   * Espera o que vier depois de "Continuar".
   * @returns {Promise<'sms'|'erro'|'logado'>}
   */
  async aguardarProximaEtapa() {
    const limite = Date.now() + TEMPO_ETAPA_MS;
    while (Date.now() < limite) {
      const caminho = new URL(this.page.url()).pathname;
      if (caminho.startsWith(URL_SMS)) return 'sms';
      if (caminho.startsWith(URL_LOGADO)) return 'logado';
      if ((await this.modalErro.isVisible()) || (await this.lerTextoErro()) !== '') return 'erro';
      await this.page.waitForTimeout(250);
    }
    throw new Error(
      `Login não avançou em ${TEMPO_ETAPA_MS / 1000}s (URL atual: ${new URL(this.page.url()).pathname}). ` +
        'Se a tela mudou, ajuste os seletores em pages/LoginPage.js.'
    );
  }

  /** Título e mensagem do modal "Encontramos um problema". */
  async lerErroCredencial() {
    await aguardarVisivel(this.modalErro, 'Modal de erro de credencial não apareceu');
    const linhas = (await this.modalErro.innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
    return { titulo: linhas[0], mensagem: linhas.slice(1).join(' ') };
  }

  /** Rótulos dos botões com texto do modal de erro (o "X" do canto não tem texto e fica de fora). */
  async lerBotoesErro() {
    await aguardarVisivel(this.modalErro, 'Modal de erro não apareceu');
    return (await this.botoesModalErro.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  }

  /** Fecha o modal pelo botão "Fechar" (aviso de usuário bloqueado). */
  async fecharErro() {
    await this.botaoFecharErro.click();
    await aguardarOculto(this.modalErro, 'Modal de erro não fechou');
  }

  /** O IBK chegou a pedir o envio de SMS (register-device) desde que a página foi criada? */
  verificarSmsSolicitado() {
    return this._smsSolicitado;
  }

  async tentarNovamente() {
    await this.botaoTentarNovamente.click();
    await aguardarOculto(this.modalErro, 'Modal de erro não fechou');
  }

  async clicarRecuperarSenha() {
    await this.botaoRecuperarSenha.click();
  }

  async clicarEsqueciSenha() {
    await this.linkEsqueciSenha.click();
  }

  async clicarCriarConta() {
    await this.botaoCriarConta.click();
  }

  // ------------------------------------------------------------ etapa 2 (SMS)

  /** Espera o IBK confirmar o envio do SMS (register-device 200). */
  async aguardarSmsEnviado() {
    const resposta = await this._cadastroDispositivo;
    if (!resposta) {
      throw new Error(`O IBK não enviou o SMS em ${TEMPO_ETAPA_MS / 1000}s (register-device não respondeu)`);
    }
    if (resposta.status() !== 200) {
      throw new Error(
        `O IBK recusou o envio do SMS (register-device ${resposta.status()}). ` +
          'Causa comum: novo login do mesmo usuário em menos de 60 s. Espere e tente de novo.'
      );
    }
    await aguardarVisivel(this.campoCodigoSms, 'Campo do código SMS não apareceu');
  }

  /** Segundos que faltam para poder reenviar o SMS ("Aguarde N segundos"); null se não houver contagem. */
  async lerContagemReenvioSms() {
    if (!(await this.textoReenvioSms.isVisible())) return null;
    const m = (await this.textoReenvioSms.innerText()).match(/(\d+)/);
    return m ? Number(m[1]) : null;
  }

  /** "Entrar" está habilitado? */
  async verificarEntrarHabilitado() {
    return this.botaoEntrar.isEnabled();
  }

  /**
   * Digita o código e clica em "Entrar".
   * @returns {Promise<{ status: number, erro: string|null }|null>} resposta do POST /device/validate-token
   *   (erro: "invalid_token", "last_token_attempt", "source_user_blocked"...); null se não houve chamada.
   */
  async informarCodigoSms(codigo) {
    await this.campoCodigoSms.fill(String(codigo));
    await aguardarHabilitado(this.botaoEntrar, 'Botão "Entrar" não habilitou após o código');
    const validacao = this.page
      .waitForResponse((r) => r.url().includes('/device/validate-token'), { timeout: TEMPO_ETAPA_MS })
      .catch(() => null);
    await this.botaoEntrar.click();
    const r = await validacao;
    if (!r) return null;
    const corpo = await r.json().catch(() => ({}));
    return { status: r.status(), erro: corpo.error || null };
  }

  async cancelarSms() {
    await this.botaoCancelarSms.click();
  }

  async aguardarVoltarAoLogin() {
    await aguardarUrl(this.page, (u) => new URL(u).pathname === URL_LOGIN, 'Não voltou para a tela de login', TEMPO_ETAPA_MS);
    await this.aguardarCarregar();
  }

  async aguardarLogado() {
    try {
      await this.page.waitForURL(`**${URL_LOGADO}`, { timeout: TEMPO_ETAPA_MS });
    } catch {
      const erro = await this.lerTextoErro();
      const caminho = new URL(this.page.url()).pathname;
      throw new Error(
        `Login não chegou a ${URL_LOGADO} (parou em ${caminho})` +
          (erro ? `: "${erro}"` : '. Se voltou para "/", o código SMS pode ter sido recusado.')
      );
    }
  }

  // ------------------------------------------------------------ login completo

  /**
   * Login completo: credenciais -> código SMS (se pedido) -> /inicio.
   * Nunca registra usuário, senha ou código em mensagens de erro.
   */
  async entrar({ usuario, senha, codigoSms }) {
    if (!usuario || !senha) {
      throw new Error('LoginPage.entrar: usuário ou senha vazios (confira o .env)');
    }
    await this.abrir();
    await this.preencherCredenciais(usuario, senha);
    const etapa = await this.continuar();

    if (etapa === 'erro') {
      const modal = (await this.modalErro.isVisible()) ? (await this.lerErroCredencial()).mensagem : '';
      throw new Error(`Login recusado pelo IBK: "${modal || (await this.lerTextoErro())}"`);
    }
    if (etapa === 'sms') {
      if (!codigoSms) {
        throw new Error('O IBK pediu o código SMS, mas SMS_CODE_HML está vazio no .env');
      }
      await this.aguardarSmsEnviado();
      await this.informarCodigoSms(codigoSms);
      await this.aguardarLogado();
    }
    // Fase 2: aqui entrará a seleção de conta (Lens), quando o novo login chegar.
  }

  /** Textos de erro/aviso visíveis (notificações, alertas, erros de campo). */
  async lerTextoErro() {
    const textos = await this.mensagensErro.allInnerTexts().catch(() => []);
    return textos.map((t) => t.trim()).filter(Boolean).join(' | ');
  }
}

module.exports = { LoginPage, URL_LOGIN, URL_SMS, URL_LOGADO };

// tests/login/login.spec.js
// Login do IBK: tela, credenciais inválidas, SMS, sucesso, logout e sessão.
// Massa dedicada: Escrow PF3 (DADOS_LOGIN.massa). Usuário bloqueado: Escrow PF1 (DADOS_LOGIN.massaBloqueada). Ordem importa:
//  - os erros de senha (CT05) e de SMS (CT10) rodam ANTES do login correto (CT11), que zera
//    os contadores. Erros de SMS ACUMULAM: o 3º sem login certo BLOQUEIA o usuário. A trava
//    do loginFlow (errarSenha/errarCodigoSms) recusa um 2º erro pendente;
//  - CT09, CT10 e CT11 gastam um SMS cada; o loginFlow espera 60 s entre eles
//    (o IBK recusa novo SMS do mesmo usuário antes disso). A suíte leva ~4 min.

const { test, expect, falharMassaCorrompida } = require('../../fixtures/guard');
const { LoginPage, URL_LOGIN, URL_SMS } = require('../../pages/LoginPage');
const { RecuperarSenhaPage } = require('../../pages/RecuperarSenhaPage');
const { TipoContaPage } = require('../../pages/TipoContaPage');
const { PaginaNaoEncontradaPage } = require('../../pages/PaginaNaoEncontradaPage');
const {
  entrarAteSms,
  entrarComSucesso,
  errarSenha,
  errarCodigoSms,
  garantirPodeErrar,
  sairDaConta,
} = require('../../flows/loginFlow');
const { consultarContaAtiva } = require('../../flows/contaFlow');
const { massas, DADOS_LOGIN } = require('../../data/massas');

const titular = massas[DADOS_LOGIN.massa].usuarios.titular;
const bloqueado = massas[DADOS_LOGIN.massaBloqueada].usuarios.titular;
const somenteDigitos = (texto) => String(texto).replace(/\D/g, '');
const TAGS = { tag: ['@regressao'] };

test.describe('Login', () => {
  // ------------------------------------------------------------ tela e validações

  test('CT01 - Exibindo a tela de login com campos, links e botões', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    await test.step('Dado que abro o Internet Banking', async () => {
      await login.abrir();
    });
    await test.step('Então vejo os campos de usuário e senha', async () => {
      await expect(login.campoUsuario).toBeVisible();
      await expect(login.campoSenha).toBeVisible();
    });
    await test.step('E vejo "Esqueci minha senha", "Continuar" e "Criar uma conta"', async () => {
      await expect(login.linkEsqueciSenha).toBeVisible();
      await expect(login.botaoContinuar).toBeVisible();
      await expect(login.botaoCriarConta).toBeVisible();
    });
  });

  test('CT02 - Mantendo "Continuar" desabilitado com campos vazios', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    await test.step('Dado que abro a tela de login sem preencher nada', async () => {
      await login.abrir();
    });
    await test.step('Então o botão "Continuar" fica desabilitado', async () => {
      await expect(login.botaoContinuar).toBeDisabled();
    });
  });

  test('CT03 - Mostrando e ocultando a senha digitada', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    await test.step('Dado que digito uma senha', async () => {
      await login.abrir();
      await login.preencherSenha(DADOS_LOGIN.senhaQualquer);
      expect(await login.lerTipoCampoSenha()).toBe('password');
    });
    await test.step('Quando clico no olho, então a senha fica visível', async () => {
      await login.alternarVisibilidadeSenha();
      expect(await login.lerTipoCampoSenha()).toBe('text');
    });
    await test.step('Quando clico de novo, então a senha volta a ficar oculta', async () => {
      await login.alternarVisibilidadeSenha();
      expect(await login.lerTipoCampoSenha()).toBe('password');
    });
  });

  // ------------------------------------------------------------ credenciais inválidas

  test('CT04 - Tentando login com usuário inexistente', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    let etapa;
    await test.step('Dado que informo um usuário sem cadastro', async () => {
      await login.abrir();
      await login.preencherCredenciais(DADOS_LOGIN.usuarioInexistente, DADOS_LOGIN.senhaInvalida);
    });
    await test.step('Quando clico em "Continuar"', async () => {
      etapa = await login.continuar();
    });
    await test.step('Então vejo o aviso de usuário ou senha incorretos e continuo no login', async () => {
      expect(etapa).toBe('erro');
      const erro = await login.lerErroCredencial();
      expect(erro.titulo).toBe('Encontramos um problema');
      expect(erro.mensagem).toContain('Usuário ou senha incorretos');
      expect(erro.mensagem).toContain('bloqueio');
      expect(new URL(page.url()).pathname).toBe(URL_LOGIN);
    });
  });

  test('CT05 - Tentando login com senha inválida', TAGS, async ({ page }) => {
    let tentativa;
    await test.step('Dado que o usuário não tem outro erro de senha pendente', async () => {
      garantirPodeErrar(titular.user, 'senha');
    });
    await test.step('Quando informo um usuário válido com a senha errada', async () => {
      tentativa = await errarSenha(page, titular, DADOS_LOGIN.senhaInvalida);
    });
    await test.step('Então vejo o aviso de usuário ou senha incorretos, sem ir para o SMS', async () => {
      expect(tentativa.etapa).toBe('erro');
      expect((await tentativa.login.lerErroCredencial()).mensagem).toContain('Usuário ou senha incorretos');
      expect(new URL(page.url()).pathname).toBe(URL_LOGIN);
    });
  });

  test('CT06 - Fechando o aviso de erro com "Tentar novamente" sem perder os dados', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    await test.step('Dado que o login foi recusado', async () => {
      await login.abrir();
      await login.preencherCredenciais(DADOS_LOGIN.usuarioInexistente, DADOS_LOGIN.senhaInvalida);
      expect(await login.continuar()).toBe('erro');
    });
    await test.step('Quando clico em "Tentar novamente"', async () => {
      await login.tentarNovamente();
    });
    await test.step('Então o aviso fecha e os campos continuam preenchidos', async () => {
      await expect(login.modalErro).toBeHidden();
      const campos = await login.lerCampos();
      expect(somenteDigitos(campos.usuario)).toBe(DADOS_LOGIN.usuarioInexistente);
      expect(campos.senha).toBe(DADOS_LOGIN.senhaInvalida);
    });
  });

  // ------------------------------------------------------------ links

  test('CT07 - Abrindo a recuperação de senha pelo login', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    const recuperar = new RecuperarSenhaPage(page);
    await test.step('Dado que estou na tela de login', async () => {
      await login.abrir();
    });
    await test.step('Quando clico em "Esqueci minha senha"', async () => {
      await login.clicarEsqueciSenha();
      await recuperar.aguardarCarregar();
    });
    await test.step('Então vejo a recuperação de senha perguntando se é conta escrow', async () => {
      expect(await recuperar.lerTela()).toEqual({
        caminho: '/recuperar-senha',
        titulo: 'Recuperar senha',
        perguntaEscrow: true,
        opcoes: [true, true],
        botoes: { continuar: true, voltar: true },
      });
    });
    await test.step('E o botão "Recuperar senha" do aviso de erro leva à mesma tela', async () => {
      await login.abrir();
      await login.preencherCredenciais(DADOS_LOGIN.usuarioInexistente, DADOS_LOGIN.senhaInvalida);
      expect(await login.continuar()).toBe('erro');
      await login.clicarRecuperarSenha();
      await recuperar.aguardarCarregar();
      expect((await recuperar.lerTela()).caminho).toBe('/recuperar-senha');
    });
  });

  test('CT08 - Abrindo a abertura de conta pelo "Criar uma conta"', TAGS, async ({ page }) => {
    const login = new LoginPage(page);
    const tipoConta = new TipoContaPage(page);
    await test.step('Dado que informo um CPF na tela de login', async () => {
      // "Criar uma conta" só habilita com o CPF preenchido.
      await login.abrir();
      await login.preencherUsuario(DADOS_LOGIN.usuarioInexistente);
    });
    await test.step('Quando clico em "Criar uma conta"', async () => {
      await login.clicarCriarConta();
      await tipoConta.aguardarCarregar();
    });
    await test.step('Então vejo a escolha entre Pessoa Física e Pessoa Jurídica', async () => {
      expect(await tipoConta.lerTela()).toEqual({
        caminho: '/tipo-de-conta',
        titulo: 'Tipo de Conta',
        opcoes: { pessoaFisica: true, pessoaJuridica: true },
      });
    });
  });

  // ------------------------------------------------------------ SMS (um SMS por teste, 60 s entre eles)

  test('CT09 - Exibindo a etapa do SMS com contagem e cancelando', TAGS, async ({ page }) => {
    test.setTimeout(3 * 60_000);
    let login;
    await test.step('Dado que informo usuário e senha corretos', async () => {
      login = await entrarAteSms(page, titular);
    });
    await test.step('Então o IBK pede o código SMS com contagem para reenvio', async () => {
      expect(new URL(page.url()).pathname).toBe(URL_SMS);
      const segundos = await login.lerContagemReenvioSms();
      expect(segundos).toBeGreaterThan(0);
      expect(segundos).toBeLessThanOrEqual(60);
      expect(await login.verificarEntrarHabilitado()).toBe(false);
    });
    await test.step('Quando clico em "Cancelar", então volto para o login', async () => {
      await login.cancelarSms();
      await login.aguardarVoltarAoLogin();
    });
  });

  test('CT10 - Tentando login com código SMS inválido', TAGS, async ({ page }) => {
    test.setTimeout(3 * 60_000);
    let login;
    let erro;
    await test.step('Dado que o usuário não tem outro erro de SMS pendente', async () => {
      // Antes de pedir o SMS: se a trava barrar, nenhum SMS é gasto.
      garantirPodeErrar(titular.user, 'sms');
    });
    await test.step('E estou na etapa do SMS', async () => {
      login = await entrarAteSms(page, titular);
    });
    await test.step('Quando informo um código errado', async () => {
      erro = await errarCodigoSms(login, titular, DADOS_LOGIN.codigoSmsInvalido);
    });
    await test.step('Então o IBK recusa o código (1º erro: invalid_token)', async () => {
      expect(erro.resposta).toEqual({ status: 400, erro: 'invalid_token' });
    });
    await test.step('E vejo "Código incorreto" e volto para o login', async () => {
      await expect.poll(() => login.lerTextoErro(), { timeout: 10_000 }).toContain('Código incorreto');
      await login.aguardarVoltarAoLogin();
    });
  });

  test.describe('Sessão', () => {
    test.describe.configure({ mode: 'serial' });
    let contexto;
    let pagina;

    test.beforeAll(async ({ browser }, testInfo) => {
      const { baseURL, locale, timezoneId } = testInfo.project.use;
      contexto = await browser.newContext({ baseURL, locale, timezoneId, serviceWorkers: 'block' });
      pagina = await contexto.newPage();
    });

    test.afterAll(async () => {
      await contexto?.close();
    });

    test('CT11 - Fazendo login com sucesso (usuário, senha e SMS)', TAGS, async () => {
      test.setTimeout(3 * 60_000);
      await test.step('Dado que informo usuário, senha e o código SMS corretos', async () => {
        await entrarComSucesso(pagina, titular, process.env.SMS_CODE_HML);
      });
      await test.step(`Então entro na conta ${massas[DADOS_LOGIN.massa].conta}`, async () => {
        const conta = await consultarContaAtiva(pagina);
        expect(conta.conta).toBe(massas[DADOS_LOGIN.massa].conta);
        expect(conta.tipo).toBe('ESCROW');
      });
    });

    test('CT12 - Saindo da conta e encerrando a sessão', TAGS, async () => {
      const naoEncontrada = new PaginaNaoEncontradaPage(pagina);
      await test.step('Dado que estou logado', async () => {
        expect(new URL(pagina.url()).pathname).toBe('/inicio');
      });
      await test.step('Quando clico em "Sair"', async () => {
        await sairDaConta(pagina);
      });
      await test.step('Então a área logada não abre mais', async () => {
        await naoEncontrada.abrir('/inicio');
        await naoEncontrada.aguardarCarregar();
      });
    });
  });

  // ------------------------------------------------------------ sem sessão

  test('CT13 - Bloqueando a área logada sem sessão', TAGS, async ({ page }) => {
    const naoEncontrada = new PaginaNaoEncontradaPage(page);
    const login = new LoginPage(page);
    await test.step('Dado que não estou logado', async () => {
      await page.context().clearCookies();
    });
    await test.step('Quando abro direto o endereço da área logada', async () => {
      await naoEncontrada.abrir('/inicio');
    });
    await test.step('Então vejo "Não encontramos esta página" em vez dos dados da conta', async () => {
      await naoEncontrada.aguardarCarregar();
      await expect(naoEncontrada.botaoIrParaLogin).toBeVisible();
    });
    await test.step('E o botão "Ir para o login" leva à tela de login', async () => {
      await naoEncontrada.irParaLogin();
      await login.aguardarCarregar();
    });
  });

  // ------------------------------------------------------------ usuário bloqueado
  // Massa: Escrow PF1, bloqueada no IBK (3 SMS errados em 16/12/2026). Usa a senha CERTA:
  // não soma erro. Se o dev desbloquear, o teste avisa "massa corrompida" (o IBK pediria SMS).

  test.describe('Usuário bloqueado', () => {
    /** Entra com usuário e senha corretos de um usuário que deve estar bloqueado. */
    async function tentarEntrarBloqueado(page) {
      const login = new LoginPage(page);
      await login.abrir();
      await login.preencherCredenciais(bloqueado.user, bloqueado.pass);
      const etapa = await login.continuar();
      if (etapa !== 'erro') {
        falharMassaCorrompida(
          `O usuário da ${DADOS_LOGIN.massaBloqueada} não está mais bloqueado (o login foi para "${etapa}"). ` +
            'Escolha outra massa bloqueada em DADOS_LOGIN.massaBloqueada ou marque estes casos como pulados.'
        );
      }
      return login;
    }

    test('CT14 - Tentando login com usuário bloqueado e senha correta', TAGS, async ({ page }) => {
      let login;
      await test.step('Dado que o usuário está bloqueado no IBK', async () => {
        // A checagem da massa acontece na tentativa: se não estiver bloqueado, falha como massa corrompida.
      });
      await test.step('Quando informo usuário e senha corretos e clico em "Continuar"', async () => {
        login = await tentarEntrarBloqueado(page);
      });
      await test.step('Então vejo o aviso de conta bloqueada orientando a procurar o SAC', async () => {
        const erro = await login.lerErroCredencial();
        expect(erro.titulo).toBe('Encontramos um problema');
        expect(erro.mensagem).toMatch(/bloquead/i);
        expect(erro.mensagem).toContain('SAC');
      });
      await test.step('E o aviso só oferece "Fechar" (sem "Tentar novamente" nem "Recuperar senha")', async () => {
        expect(await login.lerBotoesErro()).toEqual(['Fechar']);
      });
      await test.step('E o IBK não envia SMS e continuo na tela de login', async () => {
        expect(login.verificarSmsSolicitado()).toBe(false);
        expect(new URL(page.url()).pathname).toBe(URL_LOGIN);
      });
    });

    test('CT15 - Fechando o aviso de usuário bloqueado e continuando na tela de login', TAGS, async ({ page }) => {
      let login;
      await test.step('Dado que o IBK recusou o login do usuário bloqueado', async () => {
        login = await tentarEntrarBloqueado(page);
      });
      await test.step('Quando clico em "Fechar"', async () => {
        await login.fecharErro();
      });
      await test.step('Então o aviso fecha e continuo na tela de login com o usuário preenchido', async () => {
        await expect(login.modalErro).toBeHidden();
        expect(new URL(page.url()).pathname).toBe(URL_LOGIN);
        expect((await login.lerCampos()).usuario).toBe(bloqueado.user);
        await expect(login.botaoContinuar).toBeEnabled();
      });
    });
  });
});

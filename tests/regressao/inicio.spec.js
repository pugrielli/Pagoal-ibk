// tests/regressao/inicio.spec.js
// Início (Home) e navegação da área logada: saudação, saldo, cartão de perfil, menu,
// ações rápidas e a matriz de menus por tipo de conta. Só leitura e navegação: nenhum
// teste daqui grava nada no IBK.
// Massa principal: Escrow PJ (DADOS_INICIO.massa), a única com todos os menus.

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { HomePage, MENU, ACOES_RAPIDAS } = require('../../pages/HomePage');
const { massas, DADOS_INICIO, VISIBILIDADE_POR_TIPO_CONTA } = require('../../data/massas');
const { formatarDocumento } = require('../../utils/valores');

const TAGS = { tag: ['@regressao'] };
const MASCARA = /R\$ •+/;

/** Abre a Home da massa e confere, antes de tudo, se é a conta certa do catálogo. */
async function abrirHome(abrirSessao, chaveMassa) {
  const { page } = await abrirSessao({ massa: chaveMassa });
  const home = new HomePage(page);
  await home.abrir();
  await checarMassa(`conta ativa de ${chaveMassa} = ${massas[chaveMassa].conta}`, async () => {
    expect((await home.lerContaAtiva()).conta).toBe(massas[chaveMassa].conta);
  });
  return home;
}

test.describe('Início', () => {
  const massa = massas[DADOS_INICIO.massa];

  test('CT16 - Exibindo a Home com saudação, conta ativa e saldo mascarado', TAGS, async ({ abrirSessao }) => {
    let home;
    await test.step(`Dado que entro na ${DADOS_INICIO.massa}`, async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
    });
    await test.step('Então vejo a saudação com o nome da conta', async () => {
      expect(await home.lerSaudacao()).toBe(`Olá, ${massa.nomeExibido}`);
    });
    await test.step('E a barra superior mostra a agência, a conta e o selo ESCROW', async () => {
      const conta = await home.lerContaAtiva();
      expect(Number(conta.agencia)).toBe(Number(massa.agencia));
      expect(conta.conta).toBe(massa.conta);
      expect(conta.tipo).toBe('ESCROW');
    });
    await test.step('E o saldo aparece mascarado na Home e na barra superior', async () => {
      await home.aguardarSaldoCarregado();
      const saldos = await home.lerSaldosExibidos();
      expect(saldos.home).toMatch(MASCARA);
      expect(saldos.barra).toMatch(MASCARA);
    });
    await test.step('E vejo os cartões de agendados e de ações rápidas', async () => {
      expect(await home.contarAgendados()).toBeGreaterThanOrEqual(0);
      await expect(home.tituloAcoesRapidas).toBeVisible();
    });
  });

  test('CT17 - Mostrando e ocultando o saldo pelo olho', TAGS, async ({ abrirSessao }) => {
    let home;
    await test.step('Dado que estou na Home com o saldo mascarado', async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
      await home.aguardarSaldoCarregado();
      expect(await home.verificarSaldoMascarado()).toBe(true);
    });
    await test.step('Quando clico no olho do cartão de saldo, então o saldo aparece na Home e na barra', async () => {
      const saldos = await home.alternarSaldo('home');
      expect(saldos.home).toMatch(/^R\$ [\d.]+,\d{2}$/);
      expect(saldos.barra).toBe(saldos.home);
    });
    await test.step('Quando clico de novo, então os dois voltam a ficar mascarados', async () => {
      const saldos = await home.alternarSaldo('home');
      expect(saldos.home).toMatch(MASCARA);
      expect(saldos.barra).toMatch(MASCARA);
    });
    await test.step('Quando clico no olho da barra superior, então o saldo aparece nos dois lugares', async () => {
      const saldos = await home.alternarSaldo('barra');
      expect(saldos.barra).toMatch(/^R\$ [\d.]+,\d{2}$/);
      expect(saldos.home).toBe(saldos.barra);
    });
  });

  test('CT18 - Exibindo os dados da conta no cartão de perfil', TAGS, async ({ abrirSessao }) => {
    let home;
    let cartao;
    await test.step('Dado que estou na Home', async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
    });
    await test.step('Quando clico na conta ativa da barra superior', async () => {
      await home.abrirCartaoPerfil();
      cartao = await home.lerCartaoPerfil();
    });
    await test.step('Então vejo nome, CNPJ, agência e conta', async () => {
      expect(cartao.nome).toBe(massa.nomeExibido);
      expect(cartao.documento).toBe(formatarDocumento(massa.cnpj));
      expect(Number(cartao.agencia)).toBe(Number(massa.agencia));
      expect(cartao.conta).toBe(massa.conta);
    });
    await test.step('E as opções "Perfil" e "Sair"', async () => {
      expect(cartao.opcoes).toEqual(['Perfil', 'Sair']);
    });
    await test.step('Quando clico em copiar, então a agência e a conta vão para a área de transferência', async () => {
      const copiado = await home.copiarDadosConta();
      expect(copiado).toContain(`Agência ${Number(massa.agencia)}`);
      expect(copiado).toContain(`Conta ${massa.conta}`);
    });
    await test.step('Quando clico em "Perfil", então abro a tela de Perfil', async () => {
      const tela = await home.abrirPerfilPeloCartao();
      expect(tela).toEqual({ caminho: MENU.perfil.url, titulo: MENU.perfil.titulo });
    });
  });

  test('CT19 - Navegando por todos os itens do menu', TAGS, async ({ abrirSessao }) => {
    let home;
    let itens;
    await test.step(`Dado que estou na ${DADOS_INICIO.massa}, que tem todos os menus`, async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
      itens = await home.listarMenusVisiveis();
      await checarMassa('Escrow PJ com todos os itens do menu', async () => {
        expect(itens).toEqual(Object.keys(MENU));
      });
    });
    for (const item of Object.keys(MENU)) {
      await test.step(`Quando clico em "${MENU[item].texto}", então abro "${MENU[item].titulo}" (${MENU[item].url})`, async () => {
        const tela = await home.irPara(item);
        expect(tela).toEqual({ caminho: MENU[item].url, titulo: MENU[item].titulo });
      });
    }
  });

  test.describe('Menus por tipo de conta', () => {
    for (const linha of VISIBILIDADE_POR_TIPO_CONTA) {
      test(
        `${linha.caso} - Exibindo os menus da ${linha.descricao} conforme o tipo de conta`,
        { tag: ['@regressao', '@permissoes'] },
        async ({ abrirSessao }) => {
          let home;
          await test.step(`Dado que entro como titular da ${linha.descricao} (${linha.massa})`, async () => {
            home = await abrirHome(abrirSessao, linha.massa);
          });
          await test.step(`Então o menu lateral mostra: ${linha.menus.map((m) => MENU[m].texto).join(', ')}`, async () => {
            expect(await home.listarMenusVisiveis()).toEqual(linha.menus);
          });
          await test.step(`E as ações rápidas mostram: ${linha.acoesRapidas.join(', ')}`, async () => {
            expect(await home.listarAcoesRapidas()).toEqual(linha.acoesRapidas);
          });
        }
      );
    }
  });

  test('CT21 - Abrindo o extrato pelo cartão de saldo', TAGS, async ({ abrirSessao }) => {
    let home;
    await test.step('Dado que estou na Home', async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
    });
    await test.step('Quando clico em "Extrato" no cartão de saldo', async () => {
      await home.abrirExtratoPeloSaldo();
    });
    await test.step('Então abro a tela de Extrato', async () => {
      expect(home.lerCaminho()).toBe(MENU.extrato.url);
      expect(await home.lerTituloTela()).toBe(MENU.extrato.titulo);
    });
  });

  test('CT22 - Abrindo as telas pelas ações rápidas', TAGS, async ({ abrirSessao }) => {
    let home;
    await test.step('Dado que estou na Home', async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massa);
    });
    for (const [nome, destino] of Object.entries(ACOES_RAPIDAS)) {
      await test.step(`Quando clico em "${nome}", então abro "${destino.titulo}" (${destino.url})`, async () => {
        await home.abrir();
        const tela = await home.abrirAcaoRapida(nome);
        expect(tela).toEqual({ caminho: destino.url, titulo: destino.titulo });
      });
    }
  });

  test('CT23 - Abrindo a Aprovação pelo cartão de tarefas pendentes', TAGS, async ({ abrirSessao }) => {
    // Escrow PF2 tem pendências REAIS de terceiros: o teste só navega até a lista.
    let home;
    await test.step(`Dado que a ${DADOS_INICIO.massaComPendencias} tem pagamentos esperando aprovação`, async () => {
      home = await abrirHome(abrirSessao, DADOS_INICIO.massaComPendencias);
      await checarMassa(`${DADOS_INICIO.massaComPendencias} com tarefas pendentes`, async () => {
        expect(await home.contarTarefasPendentes()).toBeGreaterThan(0);
      });
    });
    await test.step('Quando clico no cartão "Tarefas pendentes"', async () => {
      await home.abrirTarefasPendentes();
    });
    await test.step('Então abro a tela de Aprovação de transações', async () => {
      expect(home.lerCaminho()).toBe(MENU.aprovacao.url);
      expect(await home.lerTituloTela()).toBe(MENU.aprovacao.titulo);
    });
  });
});

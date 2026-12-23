// tests/regressao/pix.spec.js
// Área Pix sem envio: atalhos, assistente, cadastro de contato (sem cadastrar), validações,
// navegação entre as etapas e o modal do PIN (sem confirmar). NADA é gravado: os testes
// conferem no fim que nenhum Pix foi enviado e nenhum contato foi cadastrado.
// O envio real fica no CT33 (tests/regressao/pix-rodizio.spec.js).
// Massa: Escrow PJ (DADOS_PIX.massa), contato fixo "AUT Movimento PF".

const { test, expect, checarMassa } = require('../../fixtures/guard');
const { PixPage, ATALHOS, ETAPAS, DESCRICAO_MAX, PAINEIS_ATALHO, PERIODOS_LIMITE, TIPOS_CHAVE } = require('../../pages/PixPage');
const { consultarContaAtiva } = require('../../flows/contaFlow');
const { massas, DADOS_PIX, obterContatoPix } = require('../../data/massas');
const { formatarValorCampo, formatarDocumento, formatarDataHoje } = require('../../utils/valores');

const TAGS = { tag: ['@regressao'] };
const massa = massas[DADOS_PIX.massa];
const contato = obterContatoPix(DADOS_PIX.massa, DADOS_PIX.destino);

/** Abre a Área Pix da massa, conferindo antes se a conta é a do catálogo. */
async function abrirPix(abrirSessao) {
  const { page } = await abrirSessao({ massa: DADOS_PIX.massa });
  await checarMassa(`conta ativa de ${DADOS_PIX.massa} = ${massa.conta}`, async () => {
    expect((await consultarContaAtiva(page)).conta).toBe(massa.conta);
  });
  const pix = new PixPage(page);
  await pix.abrir();
  return pix;
}

/** Garante que o teste não gravou nada no IBK. */
async function conferirNadaGravado(pix) {
  await test.step('E nenhum Pix foi enviado nem contato cadastrado', async () => {
    expect(pix.verificarEnvioSolicitado()).toBe(false);
    expect(pix.verificarContatoGravado()).toBe(false);
  });
}

test.describe('Pix', () => {
  test('CT29 - Exibindo os atalhos e o assistente do Pix', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step('Dado que abro a Área Pix', async () => {
      pix = await abrirPix(abrirSessao);
    });
    await test.step(`Então vejo os atalhos ${ATALHOS.join(', ')}`, async () => {
      expect(await pix.listarAtalhos()).toEqual(ATALHOS);
    });
    await test.step('E o assistente com as 3 etapas, começando em "Quem vai receber"', async () => {
      expect(await pix.lerAbas()).toEqual(Object.values(ETAPAS));
      expect(await pix.lerEtapaAtual()).toBe('destinatario');
    });
    await test.step('E a lista de contatos cadastrados traz os contatos fixos da conta', async () => {
      const contatos = await pix.listarContatos();
      for (const c of massa.contatosPix) {
        expect(contatos).toContainEqual({ apelido: c.apelido, chave: c.chave });
      }
    });
    await conferirNadaGravado(pix);
  });

  test('CT30 - Validando o cadastro de contato ("Cadastrar" desabilitado sem dados)', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step('Dado que abro "Transferir para outra conta"', async () => {
      pix = await abrirPix(abrirSessao);
      await pix.abrirNovoContato();
    });
    await test.step('Então "Cadastrar" começa desabilitado', async () => {
      expect(await pix.verificarCadastrarHabilitado()).toBe(false);
    });
    await test.step(`E os tipos de chave são ${Object.values(TIPOS_CHAVE).join(', ')}`, async () => {
      expect(await pix.lerTiposChave()).toEqual(Object.values(TIPOS_CHAVE));
    });
    await test.step('Quando preencho só o apelido, então "Cadastrar" continua desabilitado', async () => {
      await pix.preencherApelido(DADOS_PIX.apelidoTeste);
      expect(await pix.verificarCadastrarHabilitado()).toBe(false);
    });
    await test.step('Quando preencho também o tipo e a chave, então "Cadastrar" habilita', async () => {
      await pix.preencherNovoContato({ apelido: DADOS_PIX.apelidoTeste, tipoChave: DADOS_PIX.chaveValidaExemplo.tipo, chave: DADOS_PIX.chaveValidaExemplo.chave });
      expect(await pix.verificarCadastrarHabilitado()).toBe(true);
    });
    await test.step('Quando fecho o modal sem cadastrar, então volto à lista de contatos', async () => {
      await pix.fecharNovoContato();
      expect(await pix.lerEtapaAtual()).toBe('destinatario');
    });
    await conferirNadaGravado(pix);
  });

  test('CT31 - Avançando até a confirmação com o resumo correto, sem enviar', TAGS, async ({ abrirSessao }) => {
    let pix;
    let resumo;
    await test.step(`Dado que escolho o contato "${contato.apelido}"`, async () => {
      pix = await abrirPix(abrirSessao);
      await pix.selecionarContato(contato.apelido);
    });
    await test.step(`Quando informo ${formatarValorCampo(DADOS_PIX.valorSimulado)} e avanço`, async () => {
      await pix.preencherValor(DADOS_PIX.valorSimulado);
      await pix.avancarParaConfirmacao();
      resumo = await pix.lerConfirmacao();
    });
    await test.step('Então a confirmação mostra o tipo, o valor e a data de hoje', async () => {
      expect(resumo.tipo).toBe('Transferência Pix');
      expect(resumo.valor).toBe(formatarValorCampo(DADOS_PIX.valorSimulado));
      expect(resumo.data).toBe(formatarDataHoje());
    });
    await test.step('E a origem com o nome e o CNPJ da conta, com agência e conta mascaradas', async () => {
      expect(resumo.origem).toEqual({
        Nome: massa.nomeExibido,
        'CPF/CNPJ': formatarDocumento(massa.cnpj),
        Instituição: DADOS_PIX.instituicaoOrigem,
        Agência: '****',
        Conta: '******',
      });
    });
    await test.step('E o destino com o apelido, o nome, a chave e o documento mascarado do contato', async () => {
      expect(resumo.destino).toEqual({
        Apelido: contato.apelido,
        Nome: contato.nomeDestino,
        Chave: contato.chave,
        'CPF/CNPJ': contato.documentoDestino,
      });
    });
    await conferirNadaGravado(pix);
  });

  test('CT32 - Cancelando o envio no modal do PIN', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step('Dado que estou na confirmação de um Pix', async () => {
      pix = await abrirPix(abrirSessao);
      await pix.prepararAteConfirmacao({ apelido: contato.apelido, valor: DADOS_PIX.valorSimulado });
    });
    await test.step('Quando clico em "Confirmar", então o IBK pede o PIN com "Confirmar" desabilitado', async () => {
      await pix.abrirPin();
      expect(await pix.verificarConfirmarPinHabilitado()).toBe(false);
    });
    await test.step('Quando clico em "Cancelar", então volto para a confirmação', async () => {
      await pix.cancelarPin();
      expect(await pix.lerEtapaAtual()).toBe('confirmacao');
    });
    await conferirNadaGravado(pix);
  });

  test('CT35 - Buscando um contato que não existe', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step('Dado que estou na etapa "Quem vai receber"', async () => {
      pix = await abrirPix(abrirSessao);
    });
    await test.step(`Quando busco "${DADOS_PIX.contatoInexistente}"`, async () => {
      await pix.buscarContato(DADOS_PIX.contatoInexistente);
    });
    await test.step('Então vejo "Nenhum contato encontrado"', async () => {
      expect(await pix.verificarSemContatos()).toBe(true);
    });
  });

  test(
    'CT36 - Recusando chave Pix com formato inválido no cadastro de contato',
    {
      tag: ['@regressao'],
      annotation: {
        type: 'bug conhecido',
        description:
          'O IBK habilita "Cadastrar" com chave em formato inválido (CPF "123", e-mail sem @, chave aleatória "abc"), ' +
          'sem mensagem de erro (conferido em 16/12/2026). Marcado como falha esperada: quando corrigirem, o teste avisa.',
      },
    },
    async ({ abrirSessao }) => {
      test.fail(true, 'Bug conhecido: o cadastro de contato não valida o formato da chave');
      let pix;
      await test.step('Dado que abro "Transferir para outra conta" e informo o apelido', async () => {
        pix = await abrirPix(abrirSessao);
        await pix.abrirNovoContato();
      });
      for (const { tipo, chave } of DADOS_PIX.chavesInvalidas) {
        await test.step(`Quando informo a chave ${TIPOS_CHAVE[tipo]} "${chave}", então "Cadastrar" fica desabilitado ou aparece erro`, async () => {
          await pix.preencherNovoContato({ apelido: DADOS_PIX.apelidoTeste, tipoChave: tipo, chave });
          const recusou = !(await pix.verificarCadastrarHabilitado()) || (await pix.lerErrosNovoContato()).length > 0;
          expect.soft(recusou, `chave ${tipo} "${chave}" foi aceita`).toBe(true);
        });
      }
      await test.step('E nada foi cadastrado', async () => {
        await pix.fecharNovoContato();
        expect(pix.verificarContatoGravado()).toBe(false);
      });
    }
  );

  test('CT37 - Impedindo o avanço com valor zero', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step(`Dado que escolho o contato "${contato.apelido}" e não informo valor`, async () => {
      pix = await abrirPix(abrirSessao);
      await pix.selecionarContato(contato.apelido);
      expect(await pix.lerValorDigitado()).toBe(formatarValorCampo(0));
    });
    await test.step('Quando clico em "Avançar"', async () => {
      expect(await pix.tentarAvancar()).toBe('valor');
    });
    await test.step('Então continuo na etapa "Qual o valor"', async () => {
      expect(await pix.lerEtapaAtual()).toBe('valor');
    });
    await conferirNadaGravado(pix);
  });

  test('CT38 - Voltando entre as etapas e limitando a descrição a 50 caracteres', TAGS, async ({ abrirSessao }) => {
    let pix;
    await test.step('Dado que estou na confirmação de um Pix', async () => {
      pix = await abrirPix(abrirSessao);
      await pix.prepararAteConfirmacao({ apelido: contato.apelido, valor: DADOS_PIX.valorSimulado });
    });
    await test.step(`Então a descrição aceita no máximo ${DESCRICAO_MAX} caracteres`, async () => {
      expect(await pix.lerLimiteDescricao()).toBe(DESCRICAO_MAX);
      expect((await pix.digitarDescricaoLivre('x'.repeat(DESCRICAO_MAX + 10))).length).toBe(DESCRICAO_MAX);
    });
    await test.step('Quando clico em "Voltar", então volto para "Qual o valor" com o valor mantido', async () => {
      expect(await pix.voltar()).toBe('valor');
      expect(await pix.lerValorDigitado()).toBe(formatarValorCampo(DADOS_PIX.valorSimulado));
    });
    await test.step('Quando clico em "Voltar" de novo, então volto para "Quem vai receber"', async () => {
      expect(await pix.voltar()).toBe('destinatario');
    });
    await conferirNadaGravado(pix);
  });

  test.describe('Atalhos do Pix', () => {
    test('CT39.1 - Abrindo o atalho "Agência e conta"', TAGS, async ({ abrirSessao }) => {
      let pix;
      await test.step('Dado que estou na Área Pix', async () => {
        pix = await abrirPix(abrirSessao);
      });
      await test.step('Quando clico em "Agência e conta"', async () => {
        await pix.abrirAtalho('Agência e conta');
      });
      await test.step('Então abre o cadastro de contato com o tipo "Agência e conta" e "Cadastrar" desabilitado', async () => {
        expect(await pix.lerTipoChaveSelecionado()).toBe(TIPOS_CHAVE.AGENCIA_CONTA);
        expect(await pix.verificarCadastrarHabilitado()).toBe(false);
        await pix.fecharNovoContato();
      });
      await conferirNadaGravado(pix);
    });

    for (const [caso, atalho] of [['CT39.2', 'Pix copia e cola'], ['CT39.3', 'Receber']]) {
      test(`${caso} - Abrindo o atalho "${atalho}"`, TAGS, async ({ abrirSessao }) => {
        let pix;
        await test.step('Dado que estou na Área Pix', async () => {
          pix = await abrirPix(abrirSessao);
        });
        await test.step(`Quando clico em "${atalho}"`, async () => {
          await pix.abrirAtalho(atalho);
        });
        await test.step(`Então vejo as etapas ${PAINEIS_ATALHO[atalho].abas.join(', ')}`, async () => {
          expect(await pix.lerAbas()).toEqual(PAINEIS_ATALHO[atalho].abas);
        });
        await test.step('E "Continuar" fica desabilitado enquanto nada é informado', async () => {
          expect(await pix.verificarContinuarHabilitado()).toBe(false);
        });
        await conferirNadaGravado(pix);
      });
    }

    test('CT39.4 - Abrindo o atalho "Limites Pix"', TAGS, async ({ abrirSessao }) => {
      let pix;
      let periodos;
      await test.step('Dado que estou na Área Pix', async () => {
        pix = await abrirPix(abrirSessao);
      });
      await test.step('Quando clico em "Limites Pix"', async () => {
        await pix.abrirAtalho('Limites Pix');
        periodos = await pix.lerLimites();
      });
      await test.step(`Então vejo os períodos ${PERIODOS_LIMITE.join(', ')}`, async () => {
        expect(periodos.map((p) => p.periodo)).toEqual(PERIODOS_LIMITE);
      });
      await test.step('E cada período mostra os limites em reais, com um "Editar limite" para cada', async () => {
        const limites = periodos.flatMap((p) => p.limites);
        for (const p of periodos) expect(p.limites.length).toBeGreaterThan(0);
        for (const l of limites) expect(l.valor).toMatch(/^R\$ [\d.]+,\d{2}$/);
        expect(await pix.contarBotoesEditarLimite()).toBe(limites.length);
      });
    });

    test('CT39.5 - Abrindo o atalho "Minhas chaves" com as chaves da conta', TAGS, async ({ abrirSessao }) => {
      let pix;
      let minhas;
      await test.step('Dado que estou na Área Pix', async () => {
        pix = await abrirPix(abrirSessao);
      });
      await test.step('Quando clico em "Minhas chaves"', async () => {
        await pix.abrirAtalho('Minhas chaves');
        minhas = await pix.lerMinhasChaves();
      });
      await test.step('Então vejo as chaves Pix cadastradas na conta (catálogo)', async () => {
        for (const chave of massa.chavesPix) {
          expect(minhas.chaves).toContainEqual({ valor: chave.valor, tipo: chave.tipo });
        }
      });
      await test.step('E o contador mostra a quantidade de chaves e o máximo de 20', async () => {
        expect(minhas.quantidade).toBe(minhas.chaves.length);
        expect(minhas.maximo).toBe(20);
      });
    });
  });
});

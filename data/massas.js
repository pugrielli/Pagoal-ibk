// data/massas.js
// Catálogo de massas de teste (HML). Credenciais vêm SEMPRE do .env, nunca daqui.
// Campos marcados com "TODO" ainda precisam ser confirmados.

require('dotenv').config({ quiet: true });

// PIN é o mesmo para todos os usuários de HML; um PIN por usuário no .env sobrescreve.
const pin = (chave) => process.env[chave] || process.env.PIN_PADRAO;

// Votos (aprovar/reprovar) são permitidos em qualquer conta, mas SÓ em transações
// criadas pelo próprio teste. Ver fixtures/guard.js.

// Teto de valor por transação (R$). Helper de valor deve lançar erro acima disso.
const VALOR_MAXIMO = 1000.0;

const massas = {
  // ---------------------------------------------------------------- Movimento PJ
  movimentoPJ: {
    tipo: 'MOVIMENTO_PJ',
    titular: 'NOVA ERA SERVIÇOS CORPORATIVOS LTDA',
    cnpj: '62189235000120',
    agencia: '0001',
    conta: '390046',
    alcada: null, // TODO: confirmar (tem pendências reais, então provavelmente > 0)
    // Liberada para aprovar, reprovar e enviar Pix/transferência.
    // Tem pendências REAIS de terceiros: votar só nas transações do teste (guard.js).
    // Pix SAINDO daqui cai em alçada: só no teste de alçada (titular envia para uma
    // Escrow, aprovadores votam, executa). NÃO entra no RODIZIO_PIX.
    // Como DESTINO: usada nos testes de tipos de chave (uma chave de cada tipo abaixo).
    usoPix: { origem: 'SOMENTE_TESTE_DE_ALCADA', destino: 'TESTES_DE_TIPOS_DE_CHAVE' },
    chavesPix: [
      { tipo: 'ALEATORIA', valor: '6f7082e0-9fb1-4794-96cd-d24651146c04' },
      { tipo: 'CPF_CNPJ', valor: '62189235000120' },
      { tipo: 'CELULAR', valor: '+5583991256407' },
      { tipo: 'EMAIL', valor: 'lms.souza11@gmail.com' },
    ],
    usuarios: {
      titular: {
        user: process.env.MOV_PJ_TITULAR_USER,
        pass: process.env.MOV_PJ_TITULAR_PASS,
        pin: pin('MOV_PJ_TITULAR_PIN'),
        permissoes: ['my-account'],
      },
      consulta: {
        user: process.env.MOV_PJ_CONSULTA_USER,
        pass: process.env.MOV_PJ_CONSULTA_PASS,
        pin: pin('MOV_PJ_CONSULTA_PIN'),
        permissoes: [
          'Visualização do extrato',
          'Visualizar aprovações de alçada',
          'Visualização de saldo',
        ],
      },
      aprovador1: {
        user: process.env.MOV_PJ_APROVADOR1_USER,
        pass: process.env.MOV_PJ_APROVADOR1_PASS,
        pin: pin('MOV_PJ_APROVADOR1_PIN'),
        permissoes: ['Aprovar transações'], // TODO: confirmar se tem outras
      },
      aprovador2: {
        user: process.env.MOV_PJ_APROVADOR2_USER,
        pass: process.env.MOV_PJ_APROVADOR2_PASS,
        pin: pin('MOV_PJ_APROVADOR2_PIN'),
        permissoes: ['Aprovar transações'], // TODO: confirmar se tem outras
      },
    },
  },

  // ---------------------------------------------------------------- Movimento PF
  movimentoPF: {
    tipo: 'MOVIMENTO_PF',
    titular: 'Fernanda Carolina Mendes', // login = CPF
    nomeExibido: 'Fernanda Carolina Mendes', // como o IBK mostra na saudação e no cartão de perfil
    cpf: '46362808061',
    agencia: '0001',
    conta: '390003',
    alcada: null, // PF movimento não tem tela de Aprovação
    chavesPix: [{ tipo: 'ALEATORIA', valor: '9553f0eb-4b0b-49fa-813a-5cc1115a28eb' }],
    usuarios: {
      titular: {
        user: process.env.MOV_PF_USER,
        pass: process.env.MOV_PF_PASS,
        pin: pin('MOV_PF_PIN'),
        permissoes: ['my-account'],
      },
    },
  },

  // ---------------------------------------------------------------- Escrow PF
  // Escrow só aceita chave ALEATÓRIA (por enquanto).
  // ⛔ BLOQUEADA em 16/12/2026 (3 códigos SMS errados seguidos durante a exploração).
  // Desbloqueio pedido ao dev. Enquanto isso é a massa do cenário "usuário bloqueado"
  // (DADOS_LOGIN.massaBloqueada). O login passou a usar a escrowPF3.
  escrowPF1: {
    tipo: 'ESCROW_PF',
    titular: 'Fernanda Carolina Mendes', // login = fernanda.carol01
    // Mesmo CPF da movimento PF (390003), mas e-mail e celular DIFERENTES nos dois cadastros:
    // caso real para a unificação por CPF da Fase 2 (CON-1014 / CON-1016).
    cpf: '46362808061',
    agencia: '0001',
    conta: '390011',
    administradorFundo: 'Horizonte Gestão de Fundos Ltda',
    fundo: 'Fundo Horizonte Capital Escrow',
    alcada: 0,
    chavesPix: [], // TODO: se tiver chave aleatória, entra no rodízio
    usuarios: {
      titular: {
        user: process.env.ESCROW_PF1_USER,
        pass: process.env.ESCROW_PF1_PASS,
        pin: pin('ESCROW_PF1_PIN'),
        permissoes: ['my-account'],
      },
    },
  },

  escrowPF2: {
    nomeExibido: 'Cassia Souza Pereira', // como o IBK mostra na saudação e no cartão de perfil
    tipo: 'ESCROW_PF',
    cpf: '76479472063',
    agencia: '0001',
    conta: '389838',
    alcada: 1, // observado em 16/12/2026: Pix saiu como "Falta 1 de 1 aprovações" (antes era 0)
    chavesPix: [{ tipo: 'ALEATORIA', valor: '12561c0c-7cf2-40e8-aed5-cbc7ccdbea59' }],
    usuarios: {
      titular: {
        user: process.env.ESCROW_PF2_USER,
        pass: process.env.ESCROW_PF2_PASS,
        pin: pin('ESCROW_PF2_PIN'),
        permissoes: ['my-account'],
      },
    },
  },

  // Massa do LOGIN (tests/login). Recebida em 16/12/2026 para substituir a Escrow PF1 bloqueada.
  escrowPF3: {
    tipo: 'ESCROW_PF',
    titular: 'Geovana', // login = camilapereira583483 (o login não segue o nome)
    cpf: '58348381031',
    agencia: '0001',
    conta: '390151',
    alcada: null, // TODO: confirmar (não usada em transações por enquanto)
    chavesPix: [{ tipo: 'ALEATORIA', valor: '09535067-4fd1-4268-94bd-3ac6dcf130fc' }],
    usuarios: {
      titular: {
        user: process.env.ESCROW_PF3_USER,
        pass: process.env.ESCROW_PF3_PASS,
        pin: pin('ESCROW_PF3_PIN'),
        permissoes: ['my-account'],
      },
    },
  },

  // ---------------------------------------------------------------- Escrow PJ
  escrowPJ: {
    tipo: 'ESCROW_PJ',
    nomeFantasia: 'Grupo B2H Turismo',
    nomeExibido: 'Grupo B2H Turismo ltda', // como o IBK mostra na saudação e no cartão de perfil
    cnpj: '52129225000146',
    agencia: '0001',
    conta: '390330',
    alcada: 0,
    chavesPix: [{ tipo: 'ALEATORIA', valor: 'c70d66c7-6df5-4429-82e9-a29984def7b8' }],
    usuarios: {
      titular: {
        user: process.env.ESCROW_PJ_USER,
        pass: process.env.ESCROW_PJ_PASS,
        pin: pin('ESCROW_PJ_PIN'),
        permissoes: ['my-account'],
      },
    },
  },
};

// Contatos favorecidos FIXOS, já cadastrados no IBK (o Pix exige um contato).
// Testes só os SELECIONAM (PixPage.selecionarContato); não cadastram de novo.
// Se um sumir, é massa corrompida: recadastrar pela UI com o mesmo apelido e chave.
// nomeDestino = nome que o IBK mostra na Confirmação (vem da chave, no DICT).
function obterChavePix(chaveMassa, tipo) {
  const c = massas[chaveMassa].chavesPix.find((k) => k.tipo === tipo);
  if (!c) throw new Error(`Massa "${chaveMassa}" sem chave Pix do tipo ${tipo}`);
  return c.valor;
}

// Cadastrados na Escrow PJ (390330) em 16/12/2026.
massas.escrowPJ.contatosPix = [
  {
    apelido: 'AUT NOVA ERA aleatória',
    destino: 'movimentoPJ',
    tipoChave: 'ALEATORIA',
    chave: obterChavePix('movimentoPJ', 'ALEATORIA'),
    nomeDestino: 'Nova Ltda',
    documentoDestino: '62.189.235/0001-20',
  },
  {
    apelido: 'AUT Movimento PF', // próximo destino no RODIZIO_PIX
    destino: 'movimentoPF',
    tipoChave: 'ALEATORIA',
    chave: obterChavePix('movimentoPF', 'ALEATORIA'),
    nomeDestino: 'Fernanda Mendes',
    documentoDestino: '***.628.080-**', // CPF vem mascarado
  },
];
// Escrow PF2 (389838). "turismo" JÁ EXISTIA (não foi criado pela automação) e tem a
// chave da Escrow PJ; o IBK não aceita dois contatos com a mesma chave, então usamos ele.
// Se alguém renomear/apagar, o teste falha como massa corrompida.
massas.escrowPF2.contatosPix = [
  {
    apelido: 'turismo',
    destino: 'escrowPJ',
    tipoChave: 'ALEATORIA',
    chave: obterChavePix('escrowPJ', 'ALEATORIA'),
    nomeDestino: 'Grupo Ltda',
    documentoDestino: '52.129.225/0001-46',
  },
];

// Movimento PF (390003). Cadastrado em 16/12/2026.
massas.movimentoPF.contatosPix = [
  {
    apelido: 'AUT Escrow PF2',
    destino: 'escrowPF2',
    tipoChave: 'ALEATORIA',
    chave: obterChavePix('escrowPF2', 'ALEATORIA'),
    nomeDestino: 'Cassia Pereira',
    documentoDestino: '***.794.720-**', // CPF vem mascarado
  },
];

for (const m of Object.values(massas)) m.contatosPix = m.contatosPix || [];

// Contatos FIXOS de transferência entre contas PaGoal (aba "Para Pagoal STG" de /transferencia).
// Cadastrados pela UI em 23/12/2026. O cadastro pede SÓ o CPF/CNPJ: o IBK escolhe a conta
// sozinho e usa o nome do titular como apelido. A lista mostra agência e conta, então o teste
// seleciona pelo nome E pela conta (o CPF da Fernanda tem duas contas, 390003 e 390011: BUG-09).
// documentoConfirmacao: como a etapa "3. Confirmação" mostra o documento do destino.
massas.escrowPF2.contatosTransferencia = [
  {
    destino: 'escrowPJ',
    nome: 'Grupo B2H Turismo ltda',
    documento: '52.129.225/0001-46',
    documentoConfirmacao: '52.129.225/0001-46',
    agencia: '1',
    conta: '390330',
  },
];
massas.escrowPJ.contatosTransferencia = [
  {
    destino: 'movimentoPF',
    nome: 'Fernanda Carolina Mendes',
    documento: '463.628.080-61',
    documentoConfirmacao: '***.628.080-**',
    agencia: '1',
    conta: '390003',
  },
];
massas.movimentoPF.contatosTransferencia = [
  {
    destino: 'escrowPF2',
    nome: 'Cassia Souza Pereira',
    documento: '764.794.720-63',
    documentoConfirmacao: '***.794.720-**',
    agencia: '1',
    conta: '389838',
  },
];

for (const m of Object.values(massas)) m.contatosTransferencia = m.contatosTransferencia || [];

/** Contato fixo de transferência da massa de origem para a de destino (lança erro se não houver). */
function obterContatoTransferencia(origem, destino) {
  const c = (massas[origem]?.contatosTransferencia || []).find((k) => k.destino === destino);
  if (!c) {
    throw new Error(
      `Sem contato de transferência fixo em "${origem}" para "${destino}". Cadastre pela UI e registre em data/massas.js`
    );
  }
  return c;
}

/** Contato fixo da massa de origem para a massa de destino (lança erro se não houver). */
function obterContatoPix(origem, destino, tipoChave = 'ALEATORIA') {
  const c = (massas[origem]?.contatosPix || []).find((k) => k.destino === destino && k.tipoChave === tipoChave);
  if (!c) {
    throw new Error(`Sem contato Pix fixo em "${origem}" para "${destino}" (${tipoChave}). Cadastre pela UI e registre em data/massas.js`);
  }
  return c;
}

// Rodízio de Pix (saldo neutro ao fim do ciclo):
// Escrow PF2 -> Escrow PJ -> Movimento PF -> Escrow PF2.
// Cobre Escrow PF->PJ, Escrow->Movimento e Movimento->Escrow.
// A NOVA ERA (movimentoPJ) fica FORA de propósito: Pix saindo dela cai em alçada
// e só é exercitado no teste de alçada. Ver massas.movimentoPJ.usoPix.
const RODIZIO_PIX = ['escrowPF2', 'escrowPJ', 'movimentoPF'];

// Login (tests/login/login.spec.js). Massa dedicada: Escrow PF3 (Geovana), que não é usada
// em outros testes, então os erros de senha e os SMS do login não atrapalham o rodízio.
// Os testes de erro rodam ANTES do login correto do mesmo usuário (zera o contador
// de tentativas). Valores inválidos são fictícios, não são segredos.
// Início (tests/regressao/inicio.spec.js). Massa principal das telas comuns: Escrow PJ
// (a única com todos os menus). Tarefas pendentes: Escrow PF2 (tem pendências reais de
// terceiros; o teste SÓ navega até a lista, nunca abre nem vota).
const DADOS_INICIO = {
  massa: 'escrowPJ',
  massaComPendencias: 'escrowPF2',
};

// Matriz de visibilidade por tipo de conta (CT20.x): o que o titular vê no menu lateral e
// nas ações rápidas da Home. Conferido em HML em 16/12/2026.
const VISIBILIDADE_POR_TIPO_CONTA = [
  {
    caso: 'CT20.1',
    massa: 'escrowPJ',
    descricao: 'Escrow PJ',
    menus: ['inicio', 'aprovacao', 'pix', 'transferir', 'extrato', 'contasAPagar', 'contasAReceber', 'perfil'],
    acoesRapidas: ['Pix', 'Transferir', 'Pagar', 'Receber', 'Aprovação'],
  },
  {
    caso: 'CT20.2',
    massa: 'escrowPF2',
    descricao: 'Escrow PF',
    menus: ['inicio', 'aprovacao', 'pix', 'transferir', 'extrato', 'perfil'],
    acoesRapidas: ['Pix', 'Transferir', 'Pagar', 'Receber', 'Aprovação'],
  },
  {
    caso: 'CT20.3',
    massa: 'movimentoPF',
    descricao: 'Movimento PF',
    menus: ['inicio', 'pix', 'transferir', 'extrato', 'perfil'],
    acoesRapidas: ['Pix', 'Transferir', 'Pagar', 'Receber'],
  },
];

// Aprovação (tests/alcada/aprovacao.spec.js).
//  - massaSemPendencias: Escrow PJ (alçada 0): todas as abas vazias.
//  - massaComAlcada: Escrow PF2 (alçada 1). O teste cria um Pix pendente para destinoPix e
//    o REPROVA (o Pix não é executado; nenhum dinheiro sai). Tem pendências reais de
//    terceiros: votar só pelo id devolvido pelo próprio envio.
const DADOS_APROVACAO = {
  massaSemPendencias: 'escrowPJ',
  massaComAlcada: 'escrowPF2',
  destinoPix: 'escrowPJ',
  textoDescricao: 'Pix reprovar',
  reais: 0,
  instituicaoDestino: 'PAGOL SCD', // como o detalhe mostra uma conta PaGoal
};

// Pix sem envio (tests/regressao/pix.spec.js): telas, validações e navegação até o PIN.
// Nada é gravado: nenhum contato é cadastrado e nenhum Pix é enviado.
const DADOS_PIX = {
  massa: 'escrowPJ',
  destino: 'movimentoPF', // contato fixo "AUT Movimento PF" (massas.escrowPJ.contatosPix)
  valorSimulado: 0.37, // só digitado; nunca enviado
  instituicaoOrigem: 'PaGoal HML', // como a Confirmação mostra a PaGoal na origem
  contatoInexistente: 'zzzz contato inexistente',
  apelidoTeste: 'AUT validação (não cadastrar)',
  chaveValidaExemplo: { tipo: 'ALEATORIA', chave: '00000000-0000-0000-0000-000000000000' },
  // Formatos inválidos que o cadastro de contato deveria recusar (CT36, bug conhecido).
  chavesInvalidas: [
    { tipo: 'CPF_CNPJ', chave: '123' },
    { tipo: 'EMAIL', chave: 'email-invalido' },
    { tipo: 'ALEATORIA', chave: 'abc' },
  ],
};

const DADOS_LOGIN = {
  massa: 'escrowPF3',
  // Usuário BLOQUEADO no IBK (3 SMS errados em 16/12/2026), usado no cenário de conta bloqueada
  // enquanto o dev não desbloqueia. Desbloqueado = o CT avisa "massa corrompida".
  massaBloqueada: 'escrowPF1',
  usuarioInexistente: '00000000191', // CPF válido no formato, sem cadastro no IBK
  senhaInvalida: 'SenhaErrada123',
  codigoSmsInvalido: '000000',
  senhaQualquer: 'abc123', // só para testar mostrar/ocultar senha
};

// Parâmetros do teste de rodízio (tests/regressao/pix-rodizio.spec.js).
// reais: parte inteira do valor; os centavos são únicos por execução (execucao.novaTransacao).
const PARAMETROS_PIX_RODIZIO = { textoDescricao: 'Pix rodizio', reais: 0 };

// Rodízio de transferência entre contas PaGoal (tests/regressao/transferencia-rodizio.spec.js):
// mesmo ciclo do Pix, Escrow PF2 -> Escrow PJ -> Movimento PF -> Escrow PF2, saldo neutro.
// A transferência NÃO tem descrição: a transação do teste é identificada pelo valor
// (centavos únicos) e pelo id devolvido pelo envio.
const RODIZIO_TRANSFERENCIA = ['escrowPF2', 'escrowPJ', 'movimentoPF'];
const PARAMETROS_TRANSFERENCIA_RODIZIO = { texto: 'Transferencia rodizio', reais: 0 };

// Transferência sem envio (tests/regressao/transferencia.spec.js). Nada é gravado.
const DADOS_TRANSFERENCIA = {
  massa: 'escrowPJ',
  destino: 'movimentoPF', // contato fixo "Fernanda Carolina Mendes", conta 390003
  valorSimulado: 0.37, // só digitado; nunca enviado
  instituicao: 'PaGoal HML', // como a Confirmação mostra a PaGoal na origem e no destino
};

module.exports = {
  massas,
  VALOR_MAXIMO,
  RODIZIO_PIX,
  PARAMETROS_PIX_RODIZIO,
  RODIZIO_TRANSFERENCIA,
  PARAMETROS_TRANSFERENCIA_RODIZIO,
  DADOS_TRANSFERENCIA,
  obterContatoTransferencia,
  DADOS_LOGIN,
  DADOS_INICIO,
  DADOS_APROVACAO,
  DADOS_PIX,
  VISIBILIDADE_POR_TIPO_CONTA,
  obterContatoPix,
};

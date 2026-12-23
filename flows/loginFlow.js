// flows/loginFlow.js
// Sequências do login que passam por mais de uma tela (login -> SMS -> Home),
// com duas travas para não bloquear usuários de HML:
//
// 1. Intervalo entre SMS: o IBK recusa (400) novo envio para o mesmo usuário em < 60 s.
// 2. TRAVA DE BLOQUEIO: erros de código SMS se ACUMULAM por usuário até um login certo
//    (conferido em 16/12/2026: 1º erro "Código incorreto", 2º "Token inválido. Última
//    tentativa...", 3º "Usuário bloqueado"). Senha errada também conta (limite não
//    documentado). Por isso só se permite UM erro pendente de cada tipo: errar de novo
//    exige um login com sucesso antes (que zera o contador).
//
// O estado fica em .auth/controle-login.json (usuário gravado como hash), e vale entre
// workers, reinícios e execuções. Sem expect: devolve dados para o teste conferir.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LoginPage } = require('../pages/LoginPage');
const { HomePage } = require('../pages/HomePage');
const { dormir } = require('../utils/espera');

const INTERVALO_SMS_MS = 62_000;
const ERROS_PENDENTES_PERMITIDOS = 1;
const ARQUIVO_CONTROLE = path.join(__dirname, '..', '.auth', 'controle-login.json');

class TravaBloqueioError extends Error {
  constructor(mensagem) {
    super(`TRAVA DE BLOQUEIO: ${mensagem}`);
    this.name = 'TravaBloqueioError';
  }
}

// ------------------------------------------------------------ estado em arquivo

const gerarChave = (usuario) => crypto.createHash('sha256').update(String(usuario)).digest('hex').slice(0, 16);

function lerControle() {
  try {
    return JSON.parse(fs.readFileSync(ARQUIVO_CONTROLE, 'utf8'));
  } catch {
    return {};
  }
}

function atualizarControle(usuario, alterar) {
  const controle = lerControle();
  const chave = gerarChave(usuario);
  controle[chave] = alterar({ ultimoSms: 0, errosSms: 0, errosSenha: 0, ...controle[chave] });
  fs.mkdirSync(path.dirname(ARQUIVO_CONTROLE), { recursive: true });
  fs.writeFileSync(ARQUIVO_CONTROLE, JSON.stringify(controle));
}

function lerEstado(usuario) {
  return { ultimoSms: 0, errosSms: 0, errosSenha: 0, ...lerControle()[gerarChave(usuario)] };
}

/** Lança TravaBloqueioError se já houver erro pendente do tipo ('sms' ou 'senha'). */
function garantirPodeErrar(usuario, tipo) {
  const estado = lerEstado(usuario);
  const pendentes = tipo === 'sms' ? estado.errosSms : estado.errosSenha;
  if (pendentes >= ERROS_PENDENTES_PERMITIDOS) {
    throw new TravaBloqueioError(
      `já existe ${pendentes} erro de ${tipo === 'sms' ? 'código SMS' : 'senha'} sem login certo depois. ` +
        'Errar de novo pode BLOQUEAR o usuário no IBK. Rode antes um login com sucesso ' +
        '(ex.: npx playwright test -g "CT11 "), que zera o contador.'
    );
  }
}

// ------------------------------------------------------------ SMS

/** Espera o tempo que faltar para poder pedir outro SMS para o usuário. Devolve os ms esperados. */
async function aguardarIntervaloSms(usuario) {
  const { ultimoSms } = lerEstado(usuario);
  if (!ultimoSms) return 0;
  const falta = ultimoSms + INTERVALO_SMS_MS - Date.now();
  if (falta > 0) await dormir(falta);
  return Math.max(falta, 0);
}

/**
 * Do login até a tela do SMS (SMS enviado). Respeita o intervalo entre SMS.
 * @returns {Promise<LoginPage>} a página de login já na etapa do SMS
 */
async function entrarAteSms(page, { user, pass }) {
  await aguardarIntervaloSms(user);
  const login = new LoginPage(page);
  await login.abrir();
  await login.preencherCredenciais(user, pass);
  const etapa = await login.continuar();
  if (etapa !== 'sms') throw new Error(`Esperava a etapa do SMS depois de "Continuar", mas veio "${etapa}"`);
  // Senha certa aceita: o contador de senha errada zera.
  atualizarControle(user, (e) => ({ ...e, ultimoSms: Date.now(), errosSenha: 0 }));
  await login.aguardarSmsEnviado();
  return login;
}

/**
 * Informa um código SMS ERRADO de propósito (com a trava de bloqueio).
 * @returns {Promise<{ resposta: { status: number, erro: string|null } }>} resposta do validate-token
 */
async function errarCodigoSms(login, { user }, codigoErrado) {
  garantirPodeErrar(user, 'sms');
  const resposta = await login.informarCodigoSms(codigoErrado);
  atualizarControle(user, (e) => ({ ...e, errosSms: e.errosSms + 1 }));
  return { resposta };
}

/**
 * Tenta entrar com a senha ERRADA de propósito (com a trava de bloqueio).
 * @returns {Promise<{ login: LoginPage, etapa: string }>}
 */
async function errarSenha(page, { user }, senhaErrada) {
  garantirPodeErrar(user, 'senha');
  const login = new LoginPage(page);
  await login.abrir();
  await login.preencherCredenciais(user, senhaErrada);
  const etapa = await login.continuar();
  if (etapa === 'erro') atualizarControle(user, (e) => ({ ...e, errosSenha: e.errosSenha + 1 }));
  return { login, etapa };
}

// ------------------------------------------------------------ sucesso e saída

/** Login completo (usuário, senha e SMS) até a Home carregada. Zera os contadores de erro. */
async function entrarComSucesso(page, { user, pass }, codigoSms) {
  const login = await entrarAteSms(page, { user, pass });
  await login.informarCodigoSms(codigoSms);
  await login.aguardarLogado();
  atualizarControle(user, (e) => ({ ...e, errosSms: 0, errosSenha: 0 }));
  const home = new HomePage(page);
  await home.aguardarCarregar();
  return home;
}

/** Sai pela opção "Sair" do menu e espera voltar ao login. */
async function sairDaConta(page) {
  await new HomePage(page).sair();
  const login = new LoginPage(page);
  await login.aguardarVoltarAoLogin();
  return login;
}

module.exports = {
  TravaBloqueioError,
  garantirPodeErrar,
  aguardarIntervaloSms,
  entrarAteSms,
  errarCodigoSms,
  errarSenha,
  entrarComSucesso,
  sairDaConta,
};

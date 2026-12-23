// flows/contaFlow.js
// Consultas da conta ativa que saem da tela atual e vão para a Home.
// Sem expect: devolve os dados para o teste conferir.

const { HomePage } = require('../pages/HomePage');

/** Abre a Home e lê o saldo da conta ativa (número, ex.: 1234.56). */
async function consultarSaldo(page) {
  const home = new HomePage(page);
  await home.abrir();
  return home.lerSaldo();
}

/** Abre a Home e lê a conta ativa ({ nome, agencia, conta, tipo }). */
async function consultarContaAtiva(page) {
  const home = new HomePage(page);
  await home.abrir();
  return home.lerContaAtiva();
}

module.exports = { consultarSaldo, consultarContaAtiva };

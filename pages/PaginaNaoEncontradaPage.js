// pages/PaginaNaoEncontradaPage.js
// Tela exibida ao abrir uma rota inexistente OU a área logada sem sessão
// (conferido em HML em 16/12/2026: "Não encontramos esta página" + "Ir para o login").

const { aguardarVisivel } = require('../utils/espera');

class PaginaNaoEncontradaPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this.titulo = page.getByText('Não encontramos esta página', { exact: true });
    this.botaoIrParaLogin = page.getByRole('button', { name: 'Ir para o login' });
  }

  async abrir(caminho) {
    await this.page.goto(caminho);
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.titulo, 'Tela "Não encontramos esta página" não apareceu', 15_000);
  }

  async irParaLogin() {
    await this.botaoIrParaLogin.click();
  }
}

module.exports = { PaginaNaoEncontradaPage };

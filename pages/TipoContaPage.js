// pages/TipoContaPage.js
// /tipo-de-conta (aberta por "Criar uma conta" no login): primeira etapa da abertura de conta.
// Conferido em HML em 16/12/2026: "Tipo de Conta", opções Pessoa Física / Pessoa Jurídica, "Continuar".
// Só leitura: os testes NÃO avançam (criaria um cadastro real).

const { aguardarVisivel } = require('../utils/espera');

class TipoContaPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this.titulo = page.getByText('Tipo de Conta', { exact: true });
    this.opcaoPessoaFisica = page.getByText('Pessoa Física', { exact: true });
    this.opcaoPessoaJuridica = page.getByText('Pessoa Jurídica', { exact: true });
    this.botaoContinuar = page.getByRole('button', { name: 'Continuar', exact: true });
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.titulo, 'Tela "Tipo de Conta" não carregou', 15_000);
  }

  async lerTela() {
    return {
      caminho: new URL(this.page.url()).pathname,
      titulo: (await this.titulo.innerText()).trim(),
      opcoes: {
        pessoaFisica: await this.opcaoPessoaFisica.isVisible(),
        pessoaJuridica: await this.opcaoPessoaJuridica.isVisible(),
      },
    };
  }
}

module.exports = { TipoContaPage };

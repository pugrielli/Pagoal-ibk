// pages/RecuperarSenhaPage.js
// /recuperar-senha (aberta por "Esqueci minha senha" ou "Recuperar senha" no login).
// Conferido em HML em 16/12/2026: pergunta "É uma conta escrow?" (Sim/Não), aviso de que
// contas escrow usam login enviado por e-mail, botões "Continuar" e "Voltar".
// Só leitura: os testes NÃO avançam (o pedido envia e-mail/SMS e troca a senha da massa).

const { aguardarVisivel } = require('../utils/espera');

class RecuperarSenhaPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this.titulo = page.getByText('Recuperar senha', { exact: true }).first();
    this.textoPerguntaEscrow = page.getByText('É uma conta escrow?', { exact: true });
    this.opcaoSim = page.getByText('Sim', { exact: true });
    this.opcaoNao = page.getByText('Não', { exact: true });
    this.botaoContinuar = page.getByRole('button', { name: 'Continuar', exact: true });
    this.botaoVoltar = page.getByRole('button', { name: 'Voltar', exact: true });
  }

  async aguardarCarregar() {
    await aguardarVisivel(this.textoPerguntaEscrow, 'Tela "Recuperar senha" não carregou', 15_000);
  }

  /** Resumo do que a tela mostra (para o teste conferir). */
  async lerTela() {
    return {
      caminho: new URL(this.page.url()).pathname,
      titulo: (await this.titulo.innerText()).trim(),
      perguntaEscrow: await this.textoPerguntaEscrow.isVisible(),
      opcoes: [await this.opcaoSim.isVisible(), await this.opcaoNao.isVisible()],
      botoes: { continuar: await this.botaoContinuar.isVisible(), voltar: await this.botaoVoltar.isVisible() },
    };
  }

  async voltar() {
    await this.botaoVoltar.click();
  }
}

module.exports = { RecuperarSenhaPage };

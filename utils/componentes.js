// utils/componentes.js
// Helpers para os componentes do IBK. A interface mistura três bibliotecas:
//  - MUI: campos de texto. O <label> NÃO é ligado ao <input> (getByLabel não acha).
//  - Ant Design: modais, abas e selects (o <input> do select não aceita clique).
//  - Mantine: tela de login, cartões de atalho e modais de PIN.
// Alguns elementos têm o atributo próprio `testid` (sem "data-").

const { aguardarCondicao, aguardarVisivel } = require('./espera');

/** Elemento pelo atributo `testid` do IBK (ex.: "home_PIX_click"). */
function obterPorTestId(escopo, id) {
  return escopo.locator(`[testid="${id}"]`);
}

/**
 * Input de um TextField MUI pelo texto do rótulo.
 * @param {import('@playwright/test').Page|import('@playwright/test').Locator} escopo
 */
function obterCampoMui(escopo, rotulo) {
  // O filtro `has` é avaliado relativo a cada TextField, então tem que partir da
  // página (partir do escopo encadearia o escopo de novo e não acharia nada).
  const page = typeof escopo.page === 'function' ? escopo.page() : escopo;
  return escopo
    .locator('.MuiTextField-root')
    .filter({ has: page.locator('label', { hasText: new RegExp(`^\\s*${escaparRegex(rotulo)}\\s*$`) }) })
    .locator('input');
}

/**
 * Seleciona uma opção num select do Ant Design e espera ela ficar selecionada.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} select o `.ant-select` (ou algo que o contenha)
 * @param {string} opcao texto exato da opção
 */
async function selecionarAnt(page, select, opcao) {
  await select.locator('.ant-select-selector').first().click();
  const titulo = opcao.replace(/"/g, '\\"');
  await page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${titulo}"]`).first().click();
  await aguardarCondicao(
    async () => (await obterValorAnt(select).innerText()).trim() === opcao,
    `Select do Ant Design não ficou com a opção "${opcao}"`
  );
}

/** Locator do texto da opção selecionada num select do Ant Design. */
function obterValorAnt(select) {
  return select.locator('.ant-select-selection-item').first();
}

/**
 * Digita um PIN no teclado numérico de um modal (Mantine) e espera o campo ficar completo.
 * O campo do PIN é readonly. NUNCA usar fill(pin): em erro, o Playwright imprime o valor.
 * @param {import('@playwright/test').Locator} modal
 * @param {string} pin
 */
async function digitarPinTeclado(modal, pin) {
  if (!pin || !/^\d+$/.test(pin)) throw new Error('PIN ausente ou inválido (confira PIN_PADRAO no .env)');
  await aguardarVisivel(modal, 'Modal do PIN não está visível');
  for (const digito of pin) {
    await modal.getByRole('button', { name: digito, exact: true }).click();
  }
  // Compara só o tamanho, para o PIN não aparecer em mensagem de erro.
  await aguardarCondicao(
    async () => (await modal.locator('input[type="password"]').evaluate((e) => e.value.length)) === pin.length,
    'PIN não foi digitado por completo'
  );
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { obterPorTestId, obterCampoMui, selecionarAnt, obterValorAnt, digitarPinTeclado, escaparRegex };

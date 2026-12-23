// utils/valores.js
// Helpers de dinheiro: formatação como na tela, teto do projeto e conversão.

const { VALOR_MAXIMO } = require('../data/massas');

const formatoBRL = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Formata como aparece na tela, sem "R$": 1234.5 -> "1.234,50". */
function formatarValor(valor) {
  return formatoBRL.format(valor);
}

/** Texto do campo de valor do Pix (sem espaço): 0.57 -> "R$0,57". */
function formatarValorCampo(valor) {
  return `R$${formatarValor(valor)}`;
}

/** Texto de valor em telas de detalhe (com espaço): 0.57 -> "R$ 0,57". */
function formatarValorDetalhe(valor) {
  return `R$ ${formatarValor(valor)}`;
}

/** Lança erro se o valor estiver fora de R$ 0,01 a R$ 1.000,00 (teto do projeto). */
function validarValor(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`Valor inválido: ${valor}`);
  }
  if (valor < 0.01) throw new Error(`Valor abaixo de R$ 0,01: ${valor}`);
  if (valor > VALOR_MAXIMO) {
    throw new Error(`Valor R$ ${formatarValor(valor)} passa do teto de R$ ${formatarValor(VALOR_MAXIMO)} por transação`);
  }
  return Math.round(valor * 100) / 100;
}

/** "R$ 1.234,56" -> 1234.56 ; "-R$ 0,50" -> -0.5 */
function converterMoedaParaNumero(texto) {
  const limpo = texto.replace(/[^\d,-]/g, '').replace(',', '.');
  const n = Number(limpo);
  if (!Number.isFinite(n)) throw new Error(`Não consegui ler valor em "${texto}"`);
  return n;
}

/** Reais -> centavos inteiros (para comparar saldos sem erro de ponto flutuante). */
function converterParaCentavos(valor) {
  return Math.round(valor * 100);
}

/** Troca o espaço não separável (\u00a0) que o IBK usa por espaço comum. */
function normalizarEspacos(texto) {
  return String(texto || '').replace(/\u00a0/g, ' ');
}

/** Texto de tela em uma linha: troca \u00a0, junta espaços e quebras e tira as pontas. */
function limparTexto(texto) {
  return normalizarEspacos(texto).replace(/\s+/g, ' ').trim();
}

/** "46362808061" -> "463.628.080-61"; "52129225000146" -> "52.129.225/0001-46". */
function formatarDocumento(digitos) {
  const d = String(digitos).replace(/\D/g, '');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  throw new Error(`Documento com ${d.length} dígitos: esperava CPF (11) ou CNPJ (14)`);
}

// Documento mascarado como o IBK mostra no detalhe da aprovação:
//   CNPJ "52129225000146" -> "52.***.***/****-46"; CPF "46362808061" -> "***.628.080-**".
function mascararDocumento(digitos) {
  const d = String(digitos).replace(/\D/g, '');
  if (d.length === 14) return `${d.slice(0, 2)}.***.***/****-${d.slice(12)}`;
  if (d.length === 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  throw new Error(`Documento com ${d.length} dígitos: esperava CPF (11) ou CNPJ (14)`);
}

/** Data de hoje no fuso de Brasília, como o IBK mostra ("16/12/2026"). */
function formatarDataHoje() {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
}

module.exports = {
  limparTexto,
  formatarDataHoje,
  mascararDocumento,
  formatarDocumento,
  formatarValor,
  formatarValorCampo,
  formatarValorDetalhe,
  validarValor,
  converterMoedaParaNumero,
  converterParaCentavos,
  normalizarEspacos,
};

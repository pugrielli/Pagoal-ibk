# Pagoal-ibk · Automação E2E do Internet Banking PaGoal (HML)

Testes automatizados de ponta a ponta do Internet Banking (IBK) da PaGoal em homologação,
com **Playwright + JavaScript**. Foco na Fase 2 (Escrow + acesso multi-conta).

- Ambiente: `https://app.hml.conta.pagoal.com.br`
- Escopo: só o IBK (web). App e Backoffice ficam fora.

## Pré-requisitos

- Node.js 20 ou superior
- Acesso ao HML e às credenciais das massas (pedir ao responsável; **nunca** pelo GitHub)

## Instalação

```bash
git clone https://github.com/pugrielli/Pagoal-ibk.git
cd Pagoal-ibk
npm install
npx playwright install chromium
```

Crie o `.env` a partir do modelo e preencha usuários, senhas, PIN e o código SMS de HML:

```bash
cp .env.example .env
```

O `.env` está no `.gitignore` e **nunca** deve ser commitado.

## Como rodar

| Comando | O que roda |
|---|---|
| `npm test` | Tudo |
| `npm run test:regressao` | Testes com a tag `@regressao` |
| `npm run test:alcada` | Testes de alçada (`@alcada`) |
| `npm run test:permissoes` | Matriz de permissões (`@permissoes`) |
| `npm run test:login` | Só o login |
| `npm run test:pix` | Rodízio de Pix (CT33, **envia Pix real**) |
| `npm run test:transferencia` | Transferência (CT40 e CT41, o CT41 **transfere de verdade**) |
| `npx playwright test -g "CT01 "` | Um caso pelo número |
| `npm run relatorio` | Abre o último relatório (`relatorio/index.html`) |

Observações:
- O login pede código SMS. Cada usuário loga uma vez por execução e a sessão é reaproveitada.
  Logins seguidos do mesmo usuário esperam 60 s (regra do IBK).
- Sem retry automático: repetir um teste que movimenta dinheiro poderia duplicar a transação.
- Os valores são baixos (centavos) e os rodízios devolvem o saldo ao fim do ciclo.

## Estrutura

```
data/massas.js       # catálogo de massas: contas, usuários x permissões, contatos, parâmetros
fixtures/auth.js     # login isolado + reaproveitamento de sessão
fixtures/guard.js    # trava de voto (só transações do próprio teste) + checagem de massa
pages/               # Page Objects (uma tela cada, sem expect)
flows/               # sequências entre telas (Pix, transferência, aprovação, login)
utils/               # helpers de componentes (MUI/Ant/Mantine/PIN), esperas e valores
tests/               # login/, regressao/, alcada/, permissoes/
docs/casos-de-teste.md  # catálogo de casos (CT), situação e prioridade
docs/bugs.md            # bugs e melhorias encontrados
CLAUDE.md            # regras do projeto, domínio e notas da interface
```

## Regras importantes

- **Um teste só aprova ou reprova transações que ele mesmo criou.** As contas têm pendências
  reais de terceiros; a trava em `fixtures/guard.js` bloqueia qualquer outro voto.
- **Teto de R$ 1.000,00 por transação**, aplicado em código.
- Testes importam `test`/`expect` de `fixtures/guard.js`, não de `@playwright/test`.
- Credenciais, senhas e PINs só no `.env`. Nunca em código, logs ou anexos.

Padrões de código, nomes (`CTxx - ...`), tags e passos Dado/Quando/Então estão em `CLAUDE.md`.

## Situação

40 de 55 casos do catálogo automatizados (Login, Início, Aprovação, Pix e Transferência).
Detalhes em [`docs/casos-de-teste.md`](docs/casos-de-teste.md).

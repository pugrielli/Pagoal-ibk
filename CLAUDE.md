# AutPagoal: automação E2E do Internet Banking PaGoal

## Objetivo
Automatizar os testes principais e funcionais do Internet Banking (IBK) da PaGoal
em homologação, com foco na Fase 2 (Escrow + acesso multi-conta / Lens).

- Ambiente: HML, `https://app.hml.conta.pagoal.com.br`
- Escopo: **somente IBK (web)**. App e Backoffice ficam fora da automação.
- Stack: **Playwright + JavaScript** (Node).

## Restrições (decididas, não mudar sem perguntar)
- **Sem acesso às APIs.** Toda preparação e limpeza de dados é feita pela UI do IBK.
- **Backoffice não é automatizado**: a configuração de alçada exige TOTP e não há
  seed/mock em HML. Configuração do Backoffice = pré-condição manual, registrada
  no catálogo de massas.
- **Massas reservadas**: cada teste usa contas e usuários dedicados, descritos em
  `data/massas.js`.
- Credenciais, senhas e PINs ficam **só no `.env`** (fora do git). Nunca colocar
  segredos em código, logs, screenshots anexados ou neste arquivo.

## REGRA DE SEGURANÇA CRÍTICA
**Um teste só aprova ou reprova transações que ele mesmo criou.**
A conta movimento PJ **NOVA ERA SERVIÇOS CORPORATIVOS LTDA** (Agência 1, Conta 390046)
está liberada para aprovar, reprovar e enviar Pix/transferência, mas tem
**pendências reais de terceiros**: votar numa delas é proibido.
- Toda transação do teste nasce de `execucao.novaTransacao()` (`fixtures/guard.js`):
  descrição com marcador único (contém o RUN_ID) e valor com centavos únicos.
- Antes de votar, o Page Object chama `execucao.autorizarVoto(page, transacao, { escopo })`,
  que confere **na tela** (no detalhe/linha que recebe o voto) que a transação é do teste.
- A fixture global de `fixtures/guard.js` **bloqueia na rede** qualquer voto sem essa
  autorização e reprova o teste. Testes importam `test`/`expect` de `fixtures/guard.js`.
- Testes e Page Objects não interceptam (`route`) requisições de aprovação/reprovação.

## Domínio

### Tipos de conta
| Conta | Tela de Aprovação | Gestão de usuários no IBK | Quem gere usuários |
|---|---|---|---|
| Escrow PJ | Sim: titular ou "Aprovar transações" | Não aparece | Backoffice |
| Escrow PF | Sim: titular ou "Aprovar transações" | Não aparece | Backoffice |
| Movimento PJ | Sim, conforme permissões | Aparece (Multiacesso) | IBK/App |
| Movimento PF | Não aparece | Não aparece | n/a |

Escrow = conta de garantia: o dinheiro fica retido e só sai com as aprovações exigidas.

### Fase 2 (Lens)
- 1 pessoa = 1 CPF = 1 login para todas as contas.
- Vínculo pessoa × conta com permissões próprias. Mudar na conta A não afeta a B.
- A conta escolhida é validada a cada requisição.
- Permissões granulares (os perfis fechados Consulta/Movimentador/Master foram eliminados).
- **O login vai mudar** (username → CPF, seleção e troca de conta, entre as
  sprints 4 e 11). Por isso o login fica **isolado** em `fixtures/auth.js` e `pages/LoginPage.js`.

### Permissões relevantes
| Permissão | Efeito esperado no IBK |
|---|---|
| `my-account` (titular) | Todas as ações, inclusive aprovar |
| Aprovar transações (`transaction.approver`) | Vê Aprovações e vota. Sozinha: mostra Aprovação e **esconde o Extrato** |
| Visualização do extrato (`transaction.read`) | Abre o Extrato, **não** abre Aprovações |
| Visualizar pagamentos | Vê a lista e o detalhe; botões Aprovar/Reprovar **desabilitados** |

### Regras de alçada
- Alçada = mínimo de aprovações da conta (configurada no Backoffice; padrão 0).
- Limites: mínimo 0; máximo = aprovadores ativos − 1. Usuários bloqueados não contam.
- Voto único: a mesma pessoa não aprova duas vezes.
- Uma reprovação encerra a transação sem executar.
- Fluxo: solicita → pendente ("Falta N de M aprovações") → votos com PIN → executa
  ou encerra. Usuário sem acesso a Aprovações vê "Transação enviada para aprovação".

## Valores e autenticação
- **Teto de valor: R$ 1.000,00 por transação**, aplicado em código (helper de valor
  lança erro se passar). Padrão dos testes: valores baixos (R$ 0,01 a R$ 10,00) com
  centavos únicos por execução.
- **Login pede código SMS** (código fixo em HML, em `SMS_CODE_HML` no `.env`).
  Fazer login uma vez por usuário por execução e reaproveitar a sessão (`storageState`).
- Alçada nas Escrow (observado em 16/12/2026): **Escrow PJ = 0** (Pix executa direto); **Escrow PF2 = 1**
  (Pix fica pendente, "Falta 1 de 1 aprovações"). O catálogo dizia 0 para as duas.
- Fluxo de alçada **ativo** na NOVA ERA (Movimento PJ), votando só nas transações
  do teste. A Escrow ainda não tem alçada/usuários extras (CON-930, CON-1112, CON-929).

## Decisões de design dos testes
- **Page Objects** em `pages/`; nada de seletor solto dentro dos testes (ver "Padrões do projeto").
- **Matriz de permissões orientada a dados**: tabela (conta × permissões → o que
  deve aparecer) e um teste parametrizado que percorre a tabela.
- **Fluxos multiusuário** (solicitante + aprovadores) com vários `browser.newContext()`
  no mesmo teste.
- **Checagem de massa no início**: confirmar algo barato (alçada "M" exibida,
  menus esperados). Se divergir do catálogo, falhar com mensagem de
  **"massa corrompida"**, não como bug.
- **Identificação única**: descrição com o marcador da execução (RUN_ID) e valor com
  centavos únicos, gerados por `execucao.novaTransacao()`. O voto exige o marcador na
  tela; só o valor vale apenas em telas sem descrição (`aceitarSoValor: true`).
- **Limpeza**: pendências criadas pelo teste são reprovadas ao final.
- **Saldo neutro**: transferências em vai e volta entre duas massas próprias (A→B, B→A).
- **Pix e a NOVA ERA**: Pix saindo da NOVA ERA cai em alçada, então ela **não entra
  no rodízio de Pix** (`RODIZIO_PIX`). Pix com origem nela só no teste de alçada
  (titular envia para uma Escrow, aprovadores votam, executa). Como **destino**, ela
  é usada nos testes de tipos de chave (CPF/CNPJ, celular, e-mail, aleatória).
- **Paralelismo**: testes de alçada na mesma conta rodam em `serial`;
  o paralelismo é entre contas diferentes.
- **Sessão**: IBK só relê as permissões no login ou na renovação do token.
  Após qualquer mudança no Backoffice, deslogar e logar de novo.

## Padrões do projeto
Regras obrigatórias para todo código novo ou alterado.

**Camadas (quem pode o quê)**
| Camada | Pasta | Pode | Não pode |
|---|---|---|---|
| Teste | `tests/` | `expect`, `test.step`, chamar flows e Page Objects | seletores (`locator`, `getBy*`), dados literais de massa |
| Flow | `flows/` | sequências que passam por mais de uma tela; lançar `Error` em estado inesperado | `expect`, seletores |
| Page Object | `pages/` | ações e leituras de UMA tela; esperar estado (`utils/espera.js`) e lançar `Error` | `expect` |
| Helper | `utils/` | funções puras e helpers de componentes (MUI/Ant/Mantine, PIN, valores, esperas) | regra de negócio de teste |
| Dados | `data/massas.js` | contas, usuários, chaves, contatos, parâmetros dos testes | segredos (só no `.env`) |

- **Page Objects sem `expect`**: só ações e leituras. Esperar a tela ficar pronta é
  sincronização, não asserção: usar `utils/espera.js` (`aguardarVisivel`, `aguardarCondicao`...),
  que lança `Error` com mensagem em português. Toda asserção fica no teste.
- **Testes sem seletores**: tudo que toca a tela passa por Page Object ou flow.
- **`flows/`**: sequências entre telas (ex.: enviar Pix e, se cair em alçada, aprovar).
  Devolvem dados para o teste conferir.
- **`utils/`**: helpers reutilizáveis (`componentes.js`, `espera.js`, `valores.js`).
- **`test.step` em português no formato Dado/Quando/Então**:
  `Dado que ...`, `Quando ...`, `Então ...` (pode usar `E ...` para continuar um passo).
- **Nomes em português**: classes `XxxPage`; métodos e funções começam com verbo
  (`abrir`, `ler`, `preencher`, `obter`, `aguardar`, `enviar`...). Locators são
  propriedades com prefixo do tipo (`botaoX`, `campoX`, `modalX`).
- **Dados só em `data/massas.js`**: contas, chaves, contatos, apelidos e parâmetros
  (ex.: `PARAMETROS_PIX_RODIZIO`). Mapeamentos de texto da UI (ex.: `ETAPAS`, `MENU`)
  ficam no Page Object da tela.
- **Tags** em todo teste: `@regressao`, `@permissoes` ou `@alcada`, mais `@CON-xxxx`
  quando houver card. Ex.: `test('...', { tag: ['@regressao', '@CON-1026'] }, ...)`.
  Rodar por tag: `npx playwright test --grep @regressao`.
- **Não usar Gherkin** (sem `.feature`, Cucumber ou playwright-bdd). O Dado/Quando/Então
  fica só nos nomes dos `test.step`.
- **Nome do teste**: `CTxx - <verbo no gerúndio> <o que faz>`, ex.:
  `CT33 - Enviando Pix em rodízio entre Escrow PF2, Escrow PJ e Movimento PF com saldo neutro`.
  Numeração **única no projeto** (não por pasta), com dois dígitos (`CT01`...`CT99`, depois `CT100`).
  A numeração segue a **ordem do catálogo** (módulo a módulo, na ordem do menu: Login, Início,
  Aprovação, Pix...), contínua e sem buracos. Caso novo entra no fim do seu módulo e os módulos
  seguintes andam (renumerado em 16/12/2026 com o acordo do usuário). Quando o relatório for
  apresentado ao time, os números congelam: a partir daí, número novo = maior + 1 e nunca reaproveitar.
  Testes parametrizados (matriz) geram um nome por caso: `CT10.1`, `CT10.2`...
  Rodar um caso: `npx playwright test -g "CT01 "`.

- **Bugs encontrados**: `docs/bugs.md` (BUG-xx: passos, esperado × obtido, severidade, evidência, CT).
  Todo achado da automação ou da exploração é registrado lá e reportado ao usuário, que abre no Jira.
  Bug com teste: `test.fail()` + annotation "bug conhecido" (o relatório avisa quando corrigirem).
- **Catálogo de casos**: `docs/casos-de-teste.md` (todos os CTs por módulo, situação e prioridade).
  Todo CT novo ou alterado é registrado lá.

## Estrutura do projeto
```
playwright.config.js
.env                 # credenciais HML (gitignored)
data/massas.js       # catálogo: conta, tipo, alçada, usuários × permissões, contatos, parâmetros
fixtures/auth.js     # login isolado + storageState + sessionStorage
fixtures/guard.js    # trava de voto (só transações do teste) + checagem da massa
pages/               # Page Objects: LoginPage, HomePage, PixPage, AprovacaoPage, TransferenciaPage (ExtratoPage depois)
flows/               # sequências entre telas: pixFlow, transferenciaFlow, aprovacaoFlow, contaFlow, loginFlow
utils/               # helpers: componentes (MUI/Ant/Mantine/PIN), espera, valores
tests/login/         # login, sessão, logout         (@regressao)
tests/regressao/     # Pix, transferência, extrato   (@regressao)
tests/permissoes/    # matriz de visibilidade        (@permissoes)
tests/alcada/        # multiusuário, voto, reprovação (@alcada)
```

## Notas da interface do IBK (conferido em HML, 16/12/2026)
- **Login**: `/` (usuário + senha) → `/solicitar-sms` (só se o dispositivo for novo) → `/inicio`.
  O SMS é disparado por `register-device` ao abrir `/solicitar-sms`; digitar o código antes
  dessa chamada responder faz o app quebrar e voltar ao login sem mensagem (bug do IBK).
  Novo login do mesmo usuário em menos de 60 s faz o `register-device` responder 400.
  **Erros de login acumulam por usuário até um login certo.** Código SMS: 1º erro "Código incorreto"
  (`invalid_token`), 2º "Token inválido. Última tentativa..." (`last_token_attempt`),
  **3º "Usuário bloqueado"** (`source_user_blocked`). Senha errada mostra o modal "Encontramos um
  problema" e também conta (limite não documentado). O `flows/loginFlow.js` tem a TRAVA DE
  BLOQUEIO (`errarSenha`/`errarCodigoSms`): no máximo 1 erro pendente; nunca errar fora dela.
  O bloqueio é por login, não por CPF (Escrow PF1 bloqueada, Movimento PF do mesmo CPF seguiu ok).
  Usuário bloqueado com a senha CERTA: Keycloak 400 "Account disabled", modal "Sua conta ou usuario estão
  bloqueados, favor entre em contato com o SAC" só com "Fechar", sem SMS (não soma erro).
- O login das fixtures (`fixtures/auth.js`) passa por `loginFlow.entrarComSucesso`: espera os 60 s entre
  SMS do mesmo usuário (também entre execuções seguidas) e registra em `.auth/controle-login.json`.
- **Sessão fica no `sessionStorage`** (`session-token`, chaves do dispositivo,
  `payment-account-id` = conta ativa). O `storageState` não salva isso; `fixtures/auth.js`
  grava à parte (`.auth/<RUN_ID>/*.session.json`) e reinjeta.
- **Três bibliotecas de UI**: MUI (campos de texto, label solto: usar `obterCampoMui`),
  Ant Design (modais, abas, selects: usar `selecionarAnt`), Mantine (login, atalhos).
  Helpers em `utils/componentes.js`.
- Menu lateral tem o atributo próprio `testid` (ex.: `home_PIX_click`), sem `data-`.
  Fora isso, preferir as classes BEM do IBK (`balance-card__...`, `user-dropdown__...`).
- Pix: assistente em 3 abas; a etapa 1 exige um **contato favorecido**. Os contatos
  fixos já cadastrados ficam em `massas.<conta>.contatosPix` (helper `obterContatoPix(origem, destino)`);
  os testes só os selecionam, não cadastram de novo (cadastro = `POST /favored-contact`).
  Etapas 1 a 3 não gravam nada. "Confirmar" abre o modal do PIN; só o PIN confirmado envia
  (`POST /v2/transaction/pix-transfer`). O IBK não aceita dois contatos com a mesma chave.
  Os atalhos (Agência e conta, Pix copia e cola, Receber, Limites Pix, Minhas chaves) trocam o painel
  da própria `/pix` (a URL não muda). Valor zero: "Avançar" não avança e não mostra mensagem.
  **Bug conhecido**: o cadastro de contato aceita chave em formato inválido (CT36, `test.fail`).
  Descrição: `maxlength` 50. Voltar da Confirmação mantém o valor.
- **PIN**: o campo é readonly e só aceita o teclado numérico do modal (`digitarPinTeclado` em `utils/componentes.js`).
  Nunca usar `fill(pin)`: em erro, o Playwright imprime o valor no log.
- **Aprovação**: Pix de conta com alçada vai para `/aprovacao/detalhe-aprovacao/<id>`
  ("Falta N de M aprovações"). O detalhe **não mostra a descrição**; votar só pelo id devolvido
  pelo próprio envio (`AprovacaoPage`). Voto = `POST /v2/transaction/<id>/transaction-approvals`.
  Com alçada 1, a própria titular solicitante aprova.
  **Reprovar** usa o mesmo modal de PIN e o mesmo endpoint (corpo `"type":"REPROVE"`; aprovar = `APPROVE`);
  depois o IBK volta para `/aprovacao` e o detalhe mostra "Reprovado · Nenhuma aprovação", sem botões.
  Pix pendente **não debita** o saldo; reprovado, o saldo fica igual. Lista: 4 abas (MUI DataGrid,
  10 por página), sem coluna de descrição. Pendências do teste: `flows/aprovacaoFlow.js`
  (`criarPixPendente`, `reprovarPendencia`, `limparPendencia` no `finally`).
- **Transferência** (`/transferencia`, conferido em 23/12/2026): atalhos "Pix" (aberto por padrão, mesmo
  assistente da Área Pix), **"Para Pagoal STG"** (entre contas PaGoal: `TransferenciaPage`) e "Limites".
  Contatos próprios (cadastro só por CPF/CNPJ; o IBK escolhe a conta sozinho e usa o nome do titular como
  apelido: BUG-09). Fixos em `massas.<conta>.contatosTransferencia`; selecionar por nome **e** conta.
  A etapa 2 mostra agência/conta do destino (o flow confere antes de enviar); a Confirmação **não tem
  descrição** e não mostra a conta do destino. PIN no modal "PIN". Com alçada vai para o detalhe da aprovação,
  como o Pix (`aprovarPendencia`). Rodízio: CT41 (`RODIZIO_TRANSFERENCIA`).
- **A Escrow PF2 tem ~31 pendências reais de terceiros** (desde 10/2026, até R$ 3.000.000,00).
  Nunca votar a partir da lista; só pelo id do próprio teste.

## Ordem de trabalho
1. Regressão do núcleo (Pix em rodízio entre os tipos de conta, transferência entre contas PaGoal, extrato/saldo).
   **Boleto fora do escopo** por ora: o fluxo está com falha no IBK (decidido em 16/12/2026). Retomar quando for corrigido.
2. Matriz de visibilidade por permissão (base: CON-1026 IBK).
3. Alçada ponta a ponta na conta movimento.
4. Escrow PF/PJ conforme forem liberadas (dependem de CON-930, CON-1112, CON-929).

## Fora da automação (cobertura manual, documentar)
- Configuração de alçada no Backoffice (TOTP) e a borda "máximo = ativos − 1" no modal.
- Validação de conta por requisição (CON-1018): só testável via API.
- App mobile.

## Pontos em aberto
- **Escrow PF1 bloqueada** (16/12/2026, 3 SMS errados na exploração): desbloqueio pedido ao dev. Até lá é a massa
  dos casos de usuário bloqueado (CT14/CT15). O login usa a Escrow PF3 (Geovana, 390151).
- Base oficial de cenários da CON-1026: 53 (planilha Sprint 1) vs 40 (levantamento).
- Lista de massas a reservar com o time (contas e usuários por perfil de permissão).
- Recarga de saldo em HML.
- Duração do token em HML: a sessão caiu entre 24 e 32 min após o login (16/12/2026). Execuções longas vão precisar relogar.

## Referências
Docs em `docs/` (handover da Camila Alves Pereira de 24/11/2026, arquitetura Lens).
Atenção: `Escrow_Fase_2_Contexto_1.pdf` foi gerado por IA, contém erros e contradiz o
handover (ex.: perfis fechados). Usar o handover e o PRD como fonte de regras.
Os status do handover são de 24/11/2026; conferir no Jira (projeto Concreto, cards CON-*).

## Idioma
Responder em português. Nomes de testes e mensagens de erro também em português.

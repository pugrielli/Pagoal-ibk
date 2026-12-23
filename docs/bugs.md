# Bugs e melhorias encontrados: IBK PaGoal (HML)

Registro do que a automação e a exploração acharam, pronto para abrir no Jira (projeto Concreto).
Cada item tem passos, resultado esperado e obtido, evidência e o teste que reproduz.

- **Ambiente:** HML, `https://app.hml.conta.pagoal.com.br`, Chrome (Playwright), conferido em 16/12/2026.
- **Severidade:** 🔴 Alta (bloqueia ou causa perda/risco) · 🟠 Média (regra ou validação errada) · 🟡 Baixa (UX, texto).
- **Situação:** 🆕 a abrir · 📨 aberto no Jira (anotar o card) · ✅ corrigido (o teste confirma).

| ID | Título | Tipo | Sev. | Situação | Teste |
|---|---|---|---|---|---|
| BUG-01 | Cadastro de contato Pix aceita chave em formato inválido | Bug | 🟠 | 🆕 | CT36 |
| BUG-02 | Digitar o código SMS logo ao abrir a tela derruba o login sem mensagem | Bug | 🟠 | 🆕 | (exploração) |
| BUG-03 | Pix com valor zero: "Avançar" não faz nada e não explica | Melhoria | 🟡 | 🆕 | CT37 |
| BUG-04 | Área logada sem sessão mostra "Não encontramos esta página" | Melhoria | 🟡 | 🆕 | CT13 |
| BUG-05 | Erro de console "Missing required parameters: sitekey" em todas as telas | Bug | 🟡 | 🆕 | (todas) |
| BUG-06 | Aviso de usuário bloqueado com "usuario" sem acento | Texto | 🟡 | 🆕 | CT14 |
| BUG-07 | Aviso "Código incorreto" do SMS some em ~3 s | Melhoria | 🟡 | 🆕 | CT10 |
| BUG-08 | Lista de aprovação não mostra a descrição da transação | Melhoria | 🟡 | 🆕 | CT24 |
| BUG-09 | Transferência PaGoal por CPF escolhe a conta sozinha (CPF com mais de uma conta) | Bug | 🟠 | 🆕 | (exploração) |
| BUG-10 | Confirmação da transferência não mostra agência e conta do destino | Melhoria | 🟠 | 🆕 | CT40 |
| BUG-11 | Transferência entre contas PaGoal não tem campo de descrição | Melhoria | 🟡 | 🆕 | CT40 |

---

## BUG-01 · Cadastro de contato Pix aceita chave em formato inválido
**Tipo:** Bug · **Severidade:** 🟠 Média · **Tela:** Pix > "Transferir para outra conta" (modal "Novo dado bancário")

**Passos**
1. Entrar no IBK (ex.: Escrow PJ, conta 390330) e abrir **Pix**.
2. Clicar em **"Transferir para outra conta"**.
3. Preencher o apelido e escolher o tipo de chave **CPF/CNPJ**.
4. Digitar `123` no campo Chave Pix.
5. Repetir com **E-mail** = `email-invalido` e **Chave aleatória** = `abc`.

**Esperado:** o campo recusa o formato (mensagem de erro) e **"Cadastrar" fica desabilitado** até a chave ser válida
(CPF com 11 dígitos e dígito verificador, CNPJ com 14, e-mail com @, chave aleatória no formato UUID).

**Obtido:** "Cadastrar" **habilita** nos três casos e **nenhuma mensagem** aparece. A validação fica só para o backend.

**Evidência:** teste `CT36 - Recusando chave Pix com formato inválido no cadastro de contato`, marcado como
falha esperada (`test.fail`). Quando corrigirem, o relatório avisa: "passou inesperadamente".

**Observação:** não clicamos em "Cadastrar", para não gravar contato inválido na conta.
Vale o dev conferir também o que o backend responde.

---

## BUG-02 · Digitar o código SMS logo ao abrir a tela derruba o login sem mensagem
**Tipo:** Bug · **Severidade:** 🟠 Média · **Tela:** Login > `/solicitar-sms`

**Passos**
1. No login, informar usuário e senha corretos e clicar em **Continuar** (dispositivo novo).
2. Assim que a tela do código SMS abrir, **antes de 3 a 6 s**, digitar o código e clicar em **Entrar**.

**Esperado:** "Entrar" fica desabilitado até o SMS ser enviado, ou o login segue normalmente.

**Obtido:** o app quebra (erro React #31 no console) e **volta para a tela de login sem nenhuma mensagem**.
Isso acontece porque o envio do SMS (`POST /v2/device/register-device`) ainda não respondeu.
Um usuário rápido, ou o preenchimento automático de SMS do celular, cai nisso.

**Evidência:** observado na exploração de 16/12/2026. A automação contorna esperando o `register-device`
responder (`LoginPage.aguardarSmsEnviado`).

---

## BUG-03 · Pix com valor zero: "Avançar" não faz nada e não explica
**Tipo:** Melhoria (UX) · **Severidade:** 🟡 Baixa · **Tela:** Pix > etapa "2. Qual o valor"

**Passos:** Pix > escolher um contato > deixar o valor em `R$0,00` > clicar em **Avançar**.

**Esperado:** "Avançar" desabilitado com valor zero, ou uma mensagem como "Informe um valor maior que zero".

**Obtido:** o botão parece habilitado, o clique não faz nada e não aparece nenhuma mensagem.

**Evidência:** teste `CT37 - Impedindo o avanço com valor zero`. Ele confere que não avança e passa,
porque a regra em si funciona; o que falta é o retorno visual.

---

## BUG-04 · Área logada sem sessão mostra "Não encontramos esta página"
**Tipo:** Melhoria (UX) · **Severidade:** 🟡 Baixa · **Tela:** qualquer rota logada (ex.: `/inicio`)

**Passos:** sem estar logado (ou depois de sair), abrir direto `https://app.hml.conta.pagoal.com.br/inicio`.

**Esperado:** ir direto para o login, de preferência com um aviso de "sessão expirada".

**Obtido:** aparece a página "Não encontramos esta página" com o botão "Ir para o login". Não expõe dados,
mas confunde quem teve a sessão expirada, já que a página existe.

**Evidência:** testes `CT12` (depois do logout) e `CT13` (sem sessão).

---

## BUG-05 · Erro de console "Missing required parameters: sitekey" em todas as telas
**Tipo:** Bug (configuração) · **Severidade:** 🟡 Baixa (a confirmar com o dev) · **Tela:** todas

**Passos:** abrir o IBK com o console do navegador (F12) aberto.

**Esperado:** sem erros no console.

**Obtido:** `pageerror: Missing required parameters: sitekey`, típico de captcha (reCAPTCHA/hCaptcha)
carregado sem a chave do site. Pode indicar uma proteção anti-robô **desligada em HML** ou que não
funciona como deveria. Vale confirmar se em produção a chave está configurada.

**Evidência:** aparece em todas as execuções (o Monocart contabiliza os erros de console no resumo).

---

## BUG-06 · Aviso de usuário bloqueado com "usuario" sem acento
**Tipo:** Texto · **Severidade:** 🟡 Baixa · **Tela:** Login

**Passos:** tentar entrar com um usuário bloqueado (ex.: Escrow PF1, login `fernanda.carol01`).

**Obtido:** "Sua conta ou **usuario** estão bloqueados, favor entre em contato com o SAC".
**Esperado:** "Sua conta ou **usuário** está bloqueado. Entre em contato com o SAC." (acento e concordância).

**Evidência:** teste `CT14 - Tentando login com usuário bloqueado e senha correta`.

---

## BUG-07 · Aviso "Código incorreto" do SMS some em ~3 s
**Tipo:** Melhoria (UX) · **Severidade:** 🟡 Baixa · **Tela:** Login > código SMS

**Passos:** informar um código SMS errado e clicar em Entrar.

**Obtido:** o aviso aparece por cerca de 3 s, e a tela já volta para o início do login. Quem desviou o olhar
não sabe por que voltou. O mesmo vale para o 2º erro ("Última tentativa..."), que é **crítico**:
o próximo erro bloqueia o usuário.

**Esperado:** a mensagem fica visível até o usuário fechar, principalmente o aviso de última tentativa.

**Evidência:** teste `CT10`. Tempo medido na exploração: aparece ~2,4 s após o clique e some ~3 s depois.

---

## BUG-08 · Lista de aprovação não mostra a descrição da transação
**Tipo:** Melhoria · **Severidade:** 🟡 Baixa · **Tela:** Aprovação (lista e detalhe)

**Obtido:** a lista mostra status, valor, aprovações, data, solicitante, favorecido e agência, e o detalhe
também **não mostra a descrição** digitada no Pix. Com várias pendências parecidas (a Escrow PF2 tem
30 de terceiros, algumas com o mesmo favorecido), o aprovador não consegue saber do que se trata cada uma.

**Esperado:** mostrar a descrição (ou o identificador da solicitação) na lista e no detalhe. Numa conta
de garantia (Escrow), isso ajuda a evitar aprovar o pagamento errado.

**Evidência:** testes `CT24` e `CT26`. A API já devolve `transactionDescription` em
`GET /v2/transaction/internal-transaction`; falta exibir.

## BUG-09 · Transferência PaGoal por CPF escolhe a conta sozinha (CPF com mais de uma conta)
**Tipo:** Bug · **Severidade:** 🟠 Média · **Tela:** Transferir > "Para Pagoal STG" > "Transferir para outra conta" (modal "Novo dado bancário")
**Encontrado em:** 23/12/2026, exploração.

**Passos:**
1. Entrar com a Escrow PJ (390330) e abrir Transferir > "Para Pagoal STG" > "Transferir para outra conta".
2. Escolher CPF e digitar `463.628.080-61` (Fernanda Carolina Mendes, que tem **duas** contas PaGoal:
   Movimento PF 390003 e Escrow PF 390011).
3. Clicar em "Cadastrar".

**Obtido:** o modal pede só o CPF/CNPJ, sem agência e conta e sem lista de contas para escolher. O IBK
cadastrou o contato na conta **390003** sem perguntar (`POST /favored-contact` só com `taxIdentifier`;
a resposta traz `bankAccount: "390003"`). Na Escrow PF2 (389838), um contato com **o mesmo CPF** aponta para a
**390011**. O mesmo CPF cai numa conta diferente conforme a conta de origem, e o usuário não controla qual.

**Esperado:** quando o CPF/CNPJ tem mais de uma conta PaGoal, mostrar as contas (agência/conta e tipo)
para o usuário escolher, ou pedir agência e conta. Na Fase 2 (1 CPF = várias contas), isso fica mais
comum, e o dinheiro pode cair numa conta de garantia (Escrow) em vez da conta movimento, ou o contrário.

**Evidência:** exploração de 23/12/2026 (respostas de `POST /favored-contact`). Contatos: Escrow PJ →
"Fernanda Carolina Mendes" (390003, cadastrado pela automação); Escrow PF2 → "Fernanda Carolina Mendes" (390011, já existia).

## BUG-10 · Confirmação da transferência não mostra agência e conta do destino
**Tipo:** Melhoria · **Severidade:** 🟠 Média · **Tela:** Transferir > "Para Pagoal STG" > etapa "3. Confirmação"

**Passos:** Transferir > "Para Pagoal STG" > escolher um contato > digitar um valor > "Avançar".

**Obtido:** o bloco **Destino** mostra só Nome, CPF/CNPJ (mascarado, no caso de CPF) e Instituição. Agência e conta do
destino não aparecem (na etapa 2 aparecem). Somado ao BUG-09, o usuário confirma com o PIN sem ver
em qual conta o dinheiro vai cair.

**Esperado:** mostrar agência e conta do destino na Confirmação (mascaradas, se for regra, mas que permitam
distinguir as contas do mesmo titular).

**Evidência:** teste `CT40` (confere o bloco Destino como está hoje).

## BUG-11 · Transferência entre contas PaGoal não tem campo de descrição
**Tipo:** Melhoria · **Severidade:** 🟡 Baixa (a confirmar com o produto) · **Tela:** Transferir > "Para Pagoal STG" > etapa "3. Confirmação"

**Obtido:** o Pix tem descrição (até 50 caracteres) na Confirmação; a transferência entre contas PaGoal não tem
nenhum campo de texto. Numa Escrow com alçada, o aprovador não tem como saber do que se trata a transferência
(ver também BUG-08).

**Esperado:** campo de descrição opcional, como no Pix, exibido no comprovante, no extrato e na aprovação.

**Evidência:** teste `CT40` (confere que a Confirmação não tem campo).

# Catálogo de casos de teste: IBK PaGoal (HML)

Mapa de cenários do front do Internet Banking, do Login ao Perfil, na ordem do menu.
Numeração única no projeto (ver "Padrões do projeto" no `CLAUDE.md`): número novo =
maior existente + 1; número de caso apagado nunca é reaproveitado.

**Situação**: ✅ Automatizado · 🔜 Planejado · ✋ Manual (fora da automação) · ⛔ Bloqueado
**Prioridade**: A (núcleo/segurança) · M (funcional) · B (visual/conteúdo)

Mapeamento feito em 16/12/2026 nas massas de `data/massas.js`.

## Login · `tests/login/login.spec.js` · massa: Escrow PF3 (Geovana, conta 390151, dedicada)

> A Escrow PF1 (conta 390011) foi bloqueada em 16/12/2026 (3 códigos SMS errados seguidos na exploração). Desbloqueio pedido ao dev. Enquanto isso, ela é a massa dos casos de **usuário bloqueado** (CT14, CT15). Se for desbloqueada, esses casos avisam "massa corrompida".
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT01 | Exibindo a tela de login com campos, links e botões | B | ✅ | |
| CT02 | Mantendo "Continuar" desabilitado com campos vazios | M | ✅ | |
| CT03 | Mostrando e ocultando a senha digitada | B | ✅ | |
| CT04 | Tentando login com usuário inexistente | A | ✅ | Modal "Encontramos um problema" |
| CT05 | Tentando login com senha inválida | A | ✅ | Roda antes do login certo (zera o contador de erros) |
| CT06 | Fechando o aviso de erro com "Tentar novamente" sem perder os dados | M | ✅ | |
| CT07 | Abrindo a recuperação de senha pelo login | M | ✅ | Só abre a tela; não envia pedido |
| CT08 | Abrindo a abertura de conta pelo "Criar uma conta" | B | ✅ | Só abre a tela; não cria cadastro |
| CT09 | Exibindo a etapa do SMS com contagem e cancelando | M | ✅ | Gasta 1 SMS |
| CT10 | Tentando login com código SMS inválido | A | ✅ | "Código incorreto" e volta ao login. Erros acumulam: 3º bloqueia (trava no loginFlow) |
| CT11 | Fazendo login com sucesso (usuário, senha e SMS) | A | ✅ | |
| CT12 | Saindo da conta e encerrando a sessão | A | ✅ | |
| CT13 | Bloqueando a área logada sem sessão | A | ✅ | Mostra "Não encontramos esta página" |
| CT14 | Tentando login com usuário bloqueado e senha correta | A | ✅ | Massa: Escrow PF1 (bloqueada). Aviso "Sua conta ou usuario estão bloqueados... SAC", só "Fechar", sem SMS |
| CT15 | Fechando o aviso de usuário bloqueado e continuando na tela de login | M | ✅ | Massa: Escrow PF1 (bloqueada). Usuário continua preenchido |

## Início (Home) · `tests/regressao/inicio.spec.js` · massa: Escrow PJ (CT23: Escrow PF2)
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT16 | Exibindo a Home com saudação, conta ativa e saldo mascarado | M | ✅ | Saudação "Olá, <nome>", selo ESCROW, saldo "R$ ••••" na Home e na barra |
| CT17 | Mostrando e ocultando o saldo pelo olho | M | ✅ | O olho da Home e o da barra mostram/ocultam os dois saldos juntos |
| CT18 | Exibindo os dados da conta no cartão de perfil | B | ✅ | Nome, CNPJ, agência/conta, "Perfil" e "Sair"; botão copiar e opção Perfil |
| CT19 | Navegando por todos os itens do menu | M | ✅ | Cada item abre a URL e o título (breadcrumb) certos |
| CT20 | Exibindo os menus conforme o tipo de conta | A | ✅ | Matriz em `VISIBILIDADE_POR_TIPO_CONTA`: CT20.1 Escrow PJ (8 menus) · CT20.2 Escrow PF (6, sem Contas a Pagar/Receber) · CT20.3 Movimento PF (5, sem Aprovação) |
| CT21 | Abrindo o extrato pelo cartão de saldo | B | ✅ | |
| CT22 | Abrindo as telas pelas ações rápidas | M | ✅ | Pix, Transferir, Pagar, Receber e Aprovação |
| CT23 | Abrindo a Aprovação pelo cartão de tarefas pendentes | M | ✅ | Escrow PF2 (pendências reais de terceiros): só navega, nunca abre nem vota |

## Aprovação · `tests/alcada/aprovacao.spec.js` · massas: Escrow PJ (lista) e Escrow PF2 (pendência)
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT24 | Exibindo as abas de aprovação | B | ✅ | Pendentes, Aprovados, Reprovados, Agendados (Escrow PJ) |
| CT25 | Exibindo lista vazia em todas as abas quando não há transações | B | ✅ | Escrow PJ (alçada 0): aviso "Você não possui transações ..." em cada aba |
| CT26 | Exibindo o detalhe de um Pix pendente criado pelo teste | A | ✅ | Escrow PF2 (alçada 1). Cria Pix real e reprova no fim (limpeza). Nunca abre pendência de terceiros |
| CT27 | Reprovando um Pix pendente criado pelo teste | A | ✅ | Voto REPROVE com PIN; detalhe "Reprovado"; aparece em Reprovados; saldo não muda |
| CT28 | Desistindo da reprovação no PIN sem alterar a pendência | M | ✅ | Cancelar no PIN não vota; continua "Falta 1 de 1"; reprova no fim (limpeza) |

## Pix · `tests/regressao/pix.spec.js` (sem envio) e `pix-rodizio.spec.js` (envio) · massa: Escrow PJ
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT29 | Exibindo os atalhos e o assistente do Pix | B | ✅ | Atalhos, 3 etapas e contatos fixos da conta |
| CT30 | Validando o cadastro de contato ("Cadastrar" desabilitado sem dados) | M | ✅ | Não cadastra. 5 tipos de chave |
| CT31 | Avançando até a confirmação com o resumo correto, sem enviar | A | ✅ | Origem (agência/conta mascaradas), destino, valor e data de hoje |
| CT32 | Cancelando o envio no modal do PIN | M | ✅ | "Confirmar" desabilitado sem PIN; nenhum Pix enviado |
| CT33 | Enviando Pix em rodízio entre Escrow PF2, Escrow PJ e Movimento PF com saldo neutro | A | ✅ | `tests/regressao/pix-rodizio.spec.js`. Inclui aprovação na Escrow PF2 |
| CT34 | Enviando Pix para cada tipo de chave da NOVA ERA | M | 🔜 | Pendente de decisão: os centavos não voltam (a NOVA ERA tem alçada) e exige cadastrar contatos novos |
| CT35 | Buscando um contato que não existe | B | ✅ | "Nenhum contato encontrado" |
| CT36 | Recusando chave Pix com formato inválido no cadastro de contato | M | ✅ | 🐞 **Bug conhecido**: o IBK aceita CPF "123", e-mail sem @ e chave aleatória "abc". Falha esperada (`test.fail`) |
| CT37 | Impedindo o avanço com valor zero | M | ✅ | Não avança, mas também não mostra mensagem (melhoria de UX) |
| CT38 | Voltando entre as etapas e limitando a descrição a 50 caracteres | M | ✅ | Voltar da confirmação mantém o valor |
| CT39 | Abrindo os atalhos do Pix | M | ✅ | CT39.1 Agência e conta · CT39.2 Pix copia e cola · CT39.3 Receber · CT39.4 Limites Pix · CT39.5 Minhas chaves (chaves do catálogo) |

## Transferir · `tests/regressao/transferencia.spec.js` (sem envio) e `transferencia-rodizio.spec.js` (envio) · massas: Escrow PJ (CT40), rodízio (CT41)

> Aba "Para Pagoal STG" de `/transferencia` (a aba "Pix" é o mesmo assistente da Área Pix). Contatos fixos em
> `massas.<conta>.contatosTransferencia`, cadastrados pela UI em 23/12/2026. A transferência não tem descrição:
> a identificação é pelo valor único e pelo id devolvido pelo envio.

| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT40 | Exibindo o assistente de transferência até a confirmação, sem enviar | M | ✅ | Atalhos, 3 etapas, contato com agência/conta, destino na etapa 2, resumo (sem descrição e sem conta do destino: BUG-10, BUG-11), PIN cancelado. Nada gravado |
| CT41 | Transferindo entre contas PaGoal em rodízio com saldo neutro | A | ✅ | Escrow PF2 → Escrow PJ → Movimento PF → Escrow PF2. Escrow PF2 (alçada 1): fica pendente e a titular aprova. Confere a conta na etapa 2 antes de enviar |

## Extrato
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT42 | Exibindo as transações do período padrão (30 dias) | M | 🔜 | |
| CT43 | Filtrando por crédito e por débito | M | 🔜 | |
| CT44 | Filtrando por período | M | 🔜 | |
| CT45 | Exportando o extrato | M | 🔜 | |
| CT46 | Encontrando o Pix do rodízio no extrato pelo marcador | A | 🔜 | |

## Contas a Pagar
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT47 | Exibindo o relatório de remessas | B | 🔜 | |
| CT48 | Baixando os modelos CSV e CNAB 240 | M | 🔜 | |

## Contas a Receber
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT49 | Exibindo o relatório de retornos | B | 🔜 | |

## Perfil
| CT | Nome | Prior. | Situação | Observação |
|---|---|---|---|---|
| CT50 | Exibindo as seções do perfil | B | 🔜 | |
| CT51 | Exibindo os dispositivos cadastrados | M | 🔜 | |
| CT52 | Exibindo os limites | M | 🔜 | |
| CT53 | Abrindo termos de uso e políticas de privacidade | B | 🔜 | |
| CT54 | Validando o formulário de alterar senha, sem salvar | M | 🔜 | |
| CT55 | Validando o formulário de alterar PIN, sem salvar | M | 🔜 | |

## Fora da automação (manual) e por quê
| Cenário | Motivo |
|---|---|
| Boleto | Fluxo com falha no IBK (retomar quando corrigido) |
| Recuperação de senha até o fim | Envia e-mail/SMS e troca a senha da massa |
| Abertura de conta até o fim | Cria cadastro real |
| Alterar senha / PIN de verdade | Quebra as massas compartilhadas |
| Cancelar conta | Destrutivo |
| Envio de remessa CSV/CNAB (Contas a Pagar) | Gera pagamentos reais |
| Configuração de alçada no Backoffice | Exige TOTP |
| Validação de conta por requisição (CON-1018) | Só testável via API |

# AdotaPet — guia para agentes de IA

Leia este arquivo antes de mexer no projeto. Ele resume **o que foi feito na sessão de 16 e 17/11/2026**, as decisões tomadas e os cuidados que não aparecem só lendo o código. Complementa o `README.md` (comportamento para pessoas), o `CLAUDE.md` (instruções do projeto) e o `docs/TAREFAS.md` (quadro de tarefas).

## 1. Como trabalhar aqui

- **Quadro de tarefas:** `docs/TAREFAS.md` guarda IDs, status e histórico. Ao concluir algo, atualize o status e registre a entrega no histórico.
- **Testes:** `npm test` roda `scripts/testar-credenciais.js` (Supabase Auth com `fetch` falso) e `scripts/testar-rotas.js` (sobe o servidor em modo arquivo numa pasta temporária via `DATA_DIR`; não toca em `data/`). Rode sempre antes de entregar.
- **Checagem de sintaxe:** `node --check <arquivo>` para `lib/`, `scripts/` e `public/js/*` (menos `app.js`). Para `public/js/app.js`: `node -e "new Function('DCLogic','React',require('fs').readFileSync('public/js/app.js','utf8'))"`.
- **Servidor sem tocar na produção:** `npm start` usa o `.env` (Supabase real). Para testar, zere as variáveis do Supabase/SMTP (veja `README.md`, seção "Como testar sem tocar na produção") e use `DATA_DIR` com uma pasta temporária.
- **Nunca:** aplicar migrações no Supabase, escrever pelo MCP do Supabase (ele está **com escrita liberada** em `.mcp.json`), copiar valores do `.env`, apagar `data/` (pode ter e-mails e dados reais do usuário; em 16/11 havia lá um e-mail real de redefinição de senha).

## 2. Mapa rápido

| Área | Arquivos |
|---|---|
| Servidor | `server.js`, `lib/routes/{public,user,ong,admin,password}.js` |
| Dados | `lib/store.js` (Supabase via PostgREST ou `data/db.json`; camelCase ↔ snake_case) |
| Senhas / Supabase Auth | `lib/credentials.js` (único lugar que fala com `/auth/v1`) |
| Sessões | `lib/auth.js` (cookies próprios; tabelas `*_sessions`) |
| E-mails do servidor | `lib/mail.js`, `lib/email-templates.js` (SMTP do `.env`; sem SMTP salva em `data/emails/`) |
| Site | `public/index.html` (template `sc-if`/`sc-for`) + `public/js/app.js` (`renderVals()`), avaliados por `public/js/vendor/dc-runtime.js` |
| Painéis | `public/ong.html` + `public/js/ong.js`; `public/admin.html` + `public/js/admin.js` |
| Banco | `supabase/schema.sql` (estado final) + `supabase/migrations/*.sql` (aplicadas à mão pelo usuário) |
| E-mails do Supabase Auth | `docs/emails-supabase/*.html` (colados no painel do Supabase) |

## 3. O que foi feito (em ordem)

1. **Caixa de adoção e doações sumiam no F5:** pets de exemplo e doações que o servidor não guarda ficam no `localStorage` com a chave `adotapet:<email>` = `{ requested, donations }` (`app.js`: `componentDidUpdate`, `loadLocal`, `setUser`). Limite: só vale no mesmo navegador; trocar o e-mail no perfil "perde" esses itens.
2. **CVV:** sempre 3 dígitos (inclusive Amex, a pedido do usuário). Campos Validade/CVV com `grid-template-columns: minmax(0,1fr) minmax(0,1fr)` para não estourar o quadro.
3. **Tipos de denúncia:** 13 tipos. A lista está **duplicada** em `app.js` (`REPORT_TYPES`), `lib/routes/public.js` (`REPORT_TYPES`), `ong.js` (`REP_TYPES`) e no `check` do banco. Mudou um, mude todos.
4. **Busca e filtros na vitrine:** busca por nome, raça, espécie ou ONG; filtros de espécie, porte, sexo, idade (filhote < 12 meses, adulto ≤ 84, idoso) e saúde (`app.js`: `PET_FILTERS`).
5. **Auditoria:** pet com pedido de adoção **não pode ser excluído** (409, use o status "Oculto"; o banco apagaria os pedidos em cascata) e **doação exige login** no servidor (o doador vem de `req.user`).
6. **Login no Supabase Auth para todos** (pessoas, ONGs, admins), tarefa T08, aprovada pelo revisor em 3 rodadas:
   - O Supabase guarda a senha e envia **confirmação de cadastro** e **troca de senha**. As **sessões continuam as do site**, então revogar uma ONG corta o acesso na hora.
   - A coluna `auth_user_id` liga a linha ao usuário do Auth. Contas **antigas** (só `password_hash`) são copiadas para o Auth no primeiro login, com a mesma senha. Se a cópia falhar, a senha certa entra mesmo assim.
   - "Esqueci a senha": conta já no Auth → e-mail do Supabase (`/redefinir-senha.html#access_token…`); conta antiga → link próprio (`password_resets` + SMTP do `.env`).
   - ONG recusada que se recadastra: o usuário antigo do Auth é **apagado** e o novo passa pela confirmação (senão qualquer um assumiria o e-mail).
   - Com Supabase, o cadastro **não entra automaticamente**: mostra "Confirme seu e-mail" com "Reenviar" (`POST /api/conta/reenviar-confirmacao`).
   - O modo arquivo (sem Supabase) continua com hash scrypt local e sem confirmação; é o que os testes usam.
7. **Modelos de e-mail do Supabase em pt-BR:** `docs/emails-supabase/confirmar-cadastro.html` e `trocar-senha.html`, colados pelo usuário no painel. Mantêm `{{ .ConfirmationURL }}`.
8. **Frase de impacto da doação:** "Com R$ X: N animais podem ter acesso a castração e cirurgias", com `COST_PER_ANIMAL = 100` em `app.js` (valor de demonstração).
9. **Bandeira do cartão:** só aparece a bandeira identificada (`brandChips` vazio quando não reconhece).
10. **Denúncia com várias opções:** "O que está acontecendo?" e "Animal" aceitam várias; "Quando" continua com uma só (é um momento único). `reports.type` guarda `"abandono,fome"` (constraint por regex). Com "Outro" marcado, o campo "Qual é o outro motivo?" é obrigatório e o texto vai para o começo da descrição (`Outro motivo: …`), sem coluna nova.
11. **Admin troca a senha de contas pessoais e de ONGs** (não de admins), sem autorização da pessoa, na aba "Contas e senhas" de `/admin.html`:
    - `GET /api/admin/contas` busca por nome, e-mail, cidade ou telefone (filtra na memória até 1000 contas por tipo).
    - `POST /api/admin/contas/senha` troca a senha, confirma o e-mail no Auth, encerra as sessões e manda o e-mail `senhaAlteradaPeloAdmin`.
12. **"Não lembro o e-mail":** um link na tela de recuperar senha abre um formulário (nome, telefone, cidade, outro contato, o que a pessoa lembra). `POST /api/senha/ajuda` grava em `account_help_requests` e avisa os admins (`adminPedidoAjuda`). O admin vê os pedidos na mesma aba e marca como resolvido.
13. **`DATA_DIR`:** `lib/store.js`, `lib/mail.js` e `lib/uploads.js` aceitam uma pasta de dados alternativa (os testes usam uma temporária).

## 4. Migrações (o usuário aplica, nesta ordem)

| Arquivo | O que faz |
|---|---|
| `20261116120000_mais_tipos_denuncia.sql` | 13 tipos de denúncia (um por denúncia) |
| `20261116130000_supabase_auth.sql` | `auth_user_id`, `password_hash` opcional, índice. **Aplicar antes de subir o código do Supabase Auth**, senão todo login dá 503 |
| `20261116140000_denuncia_varios_tipos.sql` | Vários tipos por denúncia (substitui a regra da 120000) |
| `20261116150000_pedidos_ajuda_conta.sql` | Tabela `account_help_requests` com RLS "Somente o servidor" |

As ações no painel do Supabase e no `.env` estão em `docs/TAREFAS.md` → "Ações do usuário" (Confirm email, URLs, SMTP próprio, rate limit "Sign-ups and sign-ins", `SITE_URL` e SMTP no `.env`).

## 5. Cuidados e limitações conhecidas

- Nada do caminho Supabase Auth foi executado contra o projeto real; só com respostas simuladas.
- Todo login sai do IP do servidor, então o rate limit do Supabase Auth precisa ser aumentado no painel.
- Trocar o e-mail no perfil muda o e-mail no Auth sem confirmar o novo (atalho marcado com `shortcut:` em `lib/credentials.js`).
- O link de troca de senha do Supabase vale até expirar (1 h); não é revogado depois do uso.
- O admin troca senhas sem autorização da pessoa por pedido do dono do projeto. As proteções são o aviso por e-mail e a orientação de confirmar a identidade por telefone. O servidor não permite trocar a senha de admin (`ACCOUNT_KINDS` só tem `user` e `ngo`).
- Risco conhecido: a troca pelo admin também confirma o e-mail. Alguém que criou uma conta não confirmada com o e-mail de outra pessoa e pede ajuda pelo formulário poderia ganhar acesso se o admin não confirmar a identidade. O aviso vai para o e-mail verdadeiro.
- "Não lembro o e-mail" tem limite próprio (3 pedidos por IP por hora), separado do "Esqueci minha senha" (5 a cada 15 min, e cada clique no site faz 2 pedidos).
- A busca de contas do admin filtra na memória (até 1000 por tipo); trocar por busca no banco se o site crescer.
- `COST_PER_ANIMAL` é um valor fixo de demonstração.
- Os e-mails do Supabase assinam "Equipe AdotaPet" fixo (não usam o `.env`).
- Pendências baixas levantadas na revisão: teste de rota para ONG recusada duas vezes; índice unique parcial opcional em `ngo_requests.auth_user_id`; QA contra um Supabase de teste.

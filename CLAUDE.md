# AdotaPet

Site pt-BR de adoção de pets, doações e denúncias de maus-tratos.

Stack: Node/Express + HTML/CSS/JS sem build + Supabase/Postgres. Sem Supabase configurado, o projeto roda em modo arquivo, com os dados em `data/db.json`.

Leia antes de mexer no projeto:
- `README.md`: comportamento do site para as pessoas.
- `docs/README-AGENTES.md`: histórico do que já foi feito, decisões, migrações pendentes e cuidados.
- `docs/TAREFAS.md`: quadro de tarefas, se estiver em uso.

## Cuidados
- Não apagar `data/`: pode conter e-mails e dados reais.
- O MCP do Supabase (`.mcp.json`) está com escrita liberada. Não aplicar migrações nem escrever nele sem pedido explícito.
- Não copiar valores do `.env` para outros arquivos ou respostas.

## Ações do usuário
Aplicar migrações no Supabase, configurar segredos (`.env`) e publicar o site são ações do usuário. Não executar essas ações por conta própria.

# AdotaPet

## O que é

O AdotaPet é um site para adotar pets, doar para ONGs e denunciar maus-tratos. As ONGs cadastram os pets e analisam os pedidos de adoção, e os administradores aprovam as ONGs antes de elas entrarem no site.

Repositório: https://github.com/KamioujiIV/AdotaPet

## Como o site é

As capturas abaixo foram tiradas com dados fictícios, num servidor local em modo arquivo.

![Página inicial](docs/img/inicio.png)

Página inicial, para quem ainda não entrou na conta.

![Vitrine de pets](docs/img/vitrine.png)

Vitrine de pets: Biscoito e Pipoca vêm de uma ONG cadastrada; os outros são pets de exemplo que já vêm no código.

![Ficha do pet](docs/img/pet.png)

Ficha completa de um pet, com a ONG responsável.

![Revisão do pedido de adoção](docs/img/pedido-adocao.png)

Antes de enviar o pedido, você revisa os dados que a ONG vai receber e pode desistir.

![Denúncia](docs/img/denuncia.png)

Formulário de denúncia, anônima por padrão.

![Doação](docs/img/doacao.png)

Tela de doação: ONG, valor e forma de pagamento.

![Login](docs/img/login.png)

Entrar ou criar uma conta pessoal.

![Painel da ONG](docs/img/ong-painel.png)

Painel da ONG (`/ong.html`), na aba de pedidos de adoção.

![Painel do administrador](docs/img/admin.png)

Painel do administrador (`/admin.html`), com uma ONG esperando aprovação.

<img src="docs/img/inicio-celular.png" alt="Página inicial no celular" width="260">

Página inicial no celular.

## Como funciona

**Adotar.** Você cria uma conta (nome, e-mail e senha), escolhe um pet, revisa o pedido e envia com uma mensagem opcional. O telefone é obrigatório para pedir: se ainda não estiver no perfil, o site leva você para "Editar perfil" antes. O pedido vai para a ONG dona do pet, que recebe um e-mail. Na vitrine, só os pets cadastrados por ONGs aprovadas geram pedidos de verdade; os pets de exemplo que vêm no código (Luna, Milo, Bella, Nina, Amora, Thor) ficam só na sua caixa de adoção, no navegador. Você pode desistir enquanto o pedido está em análise ou depois de aprovado, e a ONG recebe um e-mail nos dois casos. Se já estava aprovado, o pet volta para a vitrine.

**A ONG analisa.** No painel, a ONG aprova ou recusa cada pedido. Ao aprovar, o pet sai da vitrine, os outros pedidos pendentes para o mesmo pet são recusados automaticamente (com e-mail para cada pessoa) e quem adotou recebe um e-mail com o contato da ONG.

**Denunciar.** Não precisa de conta. Você escolhe o tipo de situação, o animal, quando foi, o local e descreve o caso. O servidor procura o local no OpenStreetMap e manda a denúncia para a ONG aprovada mais próxima; se não achar o local, usa a ONG cuja cidade aparece no endereço. Se nenhuma ONG combinar, a denúncia fica gravada com um protocolo, mas sem ONG: hoje nenhuma ONG nem administrador vê essas denúncias. Denúncia anônima nunca fica ligada à sua conta. Quando a ONG aceita ou recusa, quem denunciou só recebe e-mail se deixou um e-mail como contato.

**Doar.** É preciso entrar na conta. Você escolhe a ONG, o valor e PIX, cartão ou boleto. **Não há pagamento real:** o QR Code do PIX, o formulário de cartão e o boleto são uma demonstração. A doação para uma ONG aprovada é gravada no banco (PIX e cartão como confirmados na hora, boleto como pendente) e aparece no painel da ONG. A "Doação geral" não é enviada ao servidor: fica só na tela.

**Cadastro e painel da ONG.** A ONG se cadastra no site e fica pendente até um administrador aprovar. Depois de aprovada, entra em `/ong.html` e tem quatro abas: Pets (cadastrar, editar e esconder pets, com foto), Pedidos de adoção, Denúncias (aceitar ou recusar) e Doações (totais por mês e por forma de pagamento).

**Aprovação pelo administrador.** Em `/admin.html`, o administrador vê as solicitações, aprova ou recusa (a ONG recebe e-mail nos dois casos) e cadastra outros administradores. Ao aprovar, o servidor busca o endereço da ONG no OpenStreetMap, em segundo plano, para ela aparecer em "ONGs perto de você". Também dá para remover a aprovação: a ONG é desconectada e os pets dela saem do site.

**Redefinir a senha.** Vale para contas pessoais, ONGs e administradores. Você informa o e-mail e recebe um link que vale por 60 minutos e abre `/redefinir-senha.html`. A resposta da tela é a mesma exista ou não a conta. Ao trocar a senha, as sessões abertas são encerradas.

**ONGs perto de você.** O navegador pega sua localização (ou a cidade digitada) e consulta `/api/abrigos`, que devolve as ONGs aprovadas a até 30 km e, se houver, as da tabela `ngos` do Supabase. Se essa consulta falhar ou não trouxer nenhuma, o próprio navegador procura abrigos no OpenStreetMap (Photon e Overpass). Só as ONGs aprovadas no AdotaPet podem receber doação gravada no banco.

## Diagramas

### Arquitetura

```mermaid
flowchart LR
  nav["Navegador<br/>index.html · ong.html · admin.html<br/>public/js/*"]
  osm["OpenStreetMap<br/>(Nominatim, Photon, Overpass)"]

  subgraph srv["Servidor Node (server.js)"]
    routes["lib/routes/*<br/>public · user · ong · admin · password"]
    abrigos["/api/abrigos<br/>(em server.js)"]
    auth["lib/auth.js<br/>sessões por cookie"]
    store["lib/store.js"]
    uploads["lib/uploads.js<br/>fotos dos pets"]
    geo["lib/geo.js"]
    mail["lib/mail.js<br/>+ lib/email-templates.js"]
  end

  sb[("Supabase<br/>Postgres + Storage")]
  file[("data/db.json<br/>data/uploads/")]
  smtp["SMTP (ex.: Gmail)"]
  eml["data/emails/*.eml"]

  nav -->|"fetch /api/..."| routes
  nav --> abrigos
  nav -->|"busca de endereço e mapa"| osm
  routes --> auth
  routes --> store
  routes --> uploads
  routes --> geo
  routes --> mail
  abrigos --> store
  abrigos -->|"tabela ngos, se configurado"| sb
  store -->|"com SUPABASE_URL e chave secreta"| sb
  store -->|"sem Supabase"| file
  uploads -->|"bucket pets"| sb
  uploads -->|"sem Supabase"| file
  geo -->|"endereço → coordenadas"| osm
  mail -->|"com SMTP configurado"| smtp
  mail -->|"sem SMTP"| eml
```

### Pedido de adoção

```mermaid
sequenceDiagram
  actor A as Adotante
  participant N as Navegador (index.html)
  participant S as Servidor (lib/routes)
  participant DB as lib/store.js
  participant M as lib/mail.js
  actor O as ONG (ong.html)

  A->>N: Escolhe o pet e toca em "Adotar"
  N->>A: Mostra a revisão do pedido
  A->>N: "Enviar pedido de adoção"
  N->>S: POST /api/adocoes { petId, message }
  S->>DB: confere pet disponível e ONG aprovada
  S->>DB: grava adoption_requests (status pending)
  S->>M: e-mail ongNovoPedido para a ONG
  S-->>N: 201 { request: { id, status } }
  O->>S: GET /api/ongs/painel/pedidos
  S-->>O: lista de pedidos
  O->>S: POST /api/ongs/painel/pedidos/:id/aprovar
  S->>DB: pedido approved, pet adopted
  S->>DB: outros pedidos pendentes do pet → rejected
  S->>M: petJaAdotado para os outros, adocaoAprovada para o adotante
  S-->>O: 200 { request, email }
```

### Denúncia

```mermaid
flowchart TD
  F["Formulário de denúncia"] -->|"POST /api/denuncias"| V{"Dados válidos?"}
  V -->|não| E["400 com o que falta"]
  V -->|sim| G["lib/geo.js procura o local"]
  G --> P{"Achou o local e há ONG<br/>aprovada com coordenadas?"}
  P -->|sim| NG["ONG mais próxima"]
  P -->|não| C{"A cidade de alguma ONG<br/>aparece no endereço?"}
  C -->|sim| NG
  C -->|não| SEM["Gravada sem ONG<br/>(nenhum painel mostra)"]
  NG --> R["Gravada em reports + e-mail ongNovaDenuncia"]
  R --> PA["Painel da ONG: aceitar ou recusar"]
  PA -->|"contato é e-mail"| AV["E-mail denunciaAceita ou denunciaRecusada"]
  SEM --> PR["Protocolo DEN-AAAA-NNNNNN para quem denunciou"]
  R --> PR
```

## Stack e pastas

Node + Express 5, sem framework de frontend e sem etapa de build. Banco no Supabase (Postgres), acessado só pelo servidor. Frontend em HTML, CSS e JS puros. Dependências: `express` e `nodemailer`.

| Caminho | O que é |
|---|---|
| `server.js` | Sobe o Express, cabeçalhos de segurança, `/api/saude` e `/api/abrigos` |
| `lib/routes/*.js` | Rotas da API (`public`, `user`, `ong`, `admin`, `password`) |
| `lib/store.js` | Único acesso ao banco: `store.table('x').select/insert/update/remove`, colunas em camelCase |
| `lib/auth.js` | Sessões por cookie; `requireUser`, `requireNgo`, `requireAdmin` |
| `lib/util.js` | `clean`, `esc`, `formatPhone`, `listProblems`, `wrap`, `rateLimiter` |
| `lib/mail.js` + `lib/email-templates.js` | Envio (`sendTemplate`) e textos dos e-mails |
| `lib/uploads.js` | Fotos dos pets: bucket `pets` do Supabase Storage ou `data/uploads/` |
| `lib/geo.js` | Endereço → coordenadas (Nominatim) e cálculo de distância |
| `lib/env.js` | Lê o `.env` sem pacotes extras e escolhe as variáveis do Supabase |
| `public/` | `index.html` (site), `ong.html` (painel da ONG), `admin.html` (painel do admin), `redefinir-senha.html` |
| `scripts/` | `criar-admin.js` (cria administrador) e `testar-email.js` (testa o SMTP) |
| `supabase/schema.sql` | Banco completo, idempotente |
| `supabase/migrations/` | Uma migration por mudança: `AAAAMMDDHHMMSS_descricao.sql` |

## Como rodar

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie o banco: no Supabase, abra o SQL Editor, cole `supabase/schema.sql` e rode.
3. Copie `.env.example` para `.env` e preencha:
   - `SUPABASE_URL`: endereço do seu projeto no Supabase.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: chave pública do Supabase (só usada se a secreta faltar, na busca de ONGs).
   - `SUPABASE_SECRET_KEY`: chave secreta do Supabase; fica só no servidor, nunca no navegador nem no Git.
   - `SITE_URL`: endereço público do site, sem barra no final, usado nos links dos e-mails.
   - `SMTP_SERVICE`: `gmail` para enviar pelo Gmail (ou use `SMTP_HOST`, `SMTP_PORT` e `SMTP_SECURE` para outro servidor).
   - `SMTP_USER`: conta que envia os e-mails.
   - `SMTP_PASS`: senha de app dessa conta (no Gmail, com verificação em 2 etapas ligada).
   - `EMAIL_FROM_NAME`: nome que aparece como remetente.
   - `EMAIL_FROM_ADDRESS`: endereço do remetente (no Gmail, o próprio `SMTP_USER` ou um alias).
   - `EMAIL_REPLY_TO`: para onde vão as respostas (opcional).
   - `EMAIL_TEAM_NAME`: assinatura dos e-mails.
   - `EMAIL_CONTACT_EMAIL`, `EMAIL_CONTACT_PHONE`, `EMAIL_CONTACT_WHATSAPP`, `EMAIL_INSTAGRAM`, `EMAIL_ADDRESS`: contatos do rodapé dos e-mails; deixe vazio o que não quiser mostrar.
   - `EMAIL_LOGO_URL`: URL pública de uma imagem de logo; vazio usa o logo em texto.
   - `PORT` (opcional): porta do servidor, padrão 3000.
4. Crie o primeiro administrador:
   ```bash
   npm run criar-admin
   ```
5. Suba o site:
   ```bash
   npm start
   ```
   O site fica em `http://localhost:3000`, o painel da ONG em `/ong.html` e o do administrador em `/admin.html`.

Para conferir o envio de e-mails: `npm run testar-email -- seu@email.com`.

## Como testar sem tocar na produção

`npm start` usa o `.env`, ou seja, o banco e o e-mail de verdade. Para testar, suba o servidor com todas as variáveis do Supabase e do SMTP zeradas:

```bash
SUPABASE_URL= SUPABASE_SECRET_KEY= NEXT_PUBLIC_SUPABASE_URL= VITE_SUPABASE_URL= SMTP_SERVICE= SMTP_HOST= PORT=3100 node server.js
```

Zere também `NEXT_PUBLIC_SUPABASE_URL` e `VITE_SUPABASE_URL`: o código aceita esses nomes como alternativa a `SUPABASE_URL` e, se um deles estiver no `.env`, o servidor cai no Supabase real.

Nesse modo os dados vão para `data/db.json`, as fotos para `data/uploads/` e os e-mails para `data/emails/`. Confira:

```bash
curl localhost:3100/api/saude
```

A resposta precisa ter `"banco":"file"`.

Teste automático: `npm test`. Ele confere o login pelo Supabase Auth com respostas simuladas (sem chamar o Supabase) e depois sobe o servidor em modo arquivo para testar exclusão de pet com pedido, doação só com login, troca de senha, denúncia com vários tipos e "Outro", pedido "não lembro o e-mail" e troca de senha pelo administrador. Usa uma pasta temporária (variável `DATA_DIR`), então não mexe no seu `data/`, e apaga essa pasta no fim.

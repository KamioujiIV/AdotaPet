// ============================================================================
//  TEXTOS DOS E-MAILS DO ADOTAPET — edite à vontade.
//
//  Cada e-mail tem:
//    subject  → assunto
//    title    → título grande dentro do e-mail
//    body     → parágrafos (cada item da lista vira um parágrafo)
//    button   → (opcional) texto do botão laranja; o link é preenchido pelo sistema
//    note     → (opcional) observação em letra menor, depois do botão
//
//  Use {{nome}} para inserir dados. As variáveis disponíveis estão listadas acima
//  de cada e-mail. Texto entre **asteriscos** fica em negrito.
//
//  Nome, contato e redes da equipe ficam no .env (EMAIL_*), veja o .env.example.
//  Depois de editar, reinicie o servidor (npm start).
// ============================================================================

module.exports = {
  // ---------- Pessoas (quem adota, doa e denuncia) ----------

  // {{nome}}
  boasVindas: {
    subject: 'Bem-vindo(a) ao AdotaPet, {{nome}}! 🐾',
    title: 'Que bom ter você aqui!',
    body: [
      'Olá, **{{nome}}**!',
      'Sua conta no AdotaPet foi criada. Agora você pode pedir a adoção de um amigo de quatro patas, doar para ONGs perto de você e acompanhar suas denúncias de maus-tratos.',
      'Dica: complete seu perfil com o telefone — as ONGs usam esse contato para combinar a adoção.',
    ],
    button: 'Ver animais para adoção',
  },

  // {{nome}}
  senhaAlterada: {
    subject: 'Sua senha foi alterada — AdotaPet',
    title: 'Senha alterada',
    body: [
      'Olá, **{{nome}}**.',
      'A senha da sua conta no AdotaPet foi alterada agora.',
    ],
    note: 'Se não foi você, use "Esqueci minha senha" imediatamente e fale com a nossa equipe.',
  },

  // {{nome}}, {{minutos}}
  redefinirSenha: {
    subject: 'Crie uma nova senha — AdotaPet',
    title: 'Criar uma nova senha',
    body: [
      'Olá, **{{nome}}**!',
      'Recebemos um pedido para trocar a senha da sua conta no AdotaPet.',
    ],
    button: 'Criar nova senha',
    note: 'O link vale por {{minutos}} minutos e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha atual continua valendo.',
  },

  // {{nome}}
  cadastroComEmailExistente: {
    subject: 'Alguém tentou criar uma conta com seu e-mail — AdotaPet',
    title: 'Cadastro com o seu e-mail',
    body: [
      'Olá.',
      'Recebemos um pedido de cadastro no AdotaPet usando este e-mail, mas ele já tem uma conta ou uma solicitação de ONG.',
    ],
    button: 'Entrar no AdotaPet',
    note: 'Se foi você, entre na sua conta ou use "Esqueci minha senha". Se não foi você, ignore este e-mail: nada foi alterado.',
  },

  // {{nome}}, {{pet}}, {{ong}}, {{telefoneOng}}, {{emailOng}}, {{mensagem}}
  adocaoAprovada: {
    subject: 'Pedido aprovado: {{pet}} vai para casa com você! 🎉',
    title: 'Adoção aprovada!',
    body: [
      'Olá, **{{nome}}**!',
      'A ONG **{{ong}}** aprovou o seu pedido de adoção de **{{pet}}**.',
      'Entre em contato para combinar os próximos passos: **{{telefoneOng}}** · {{emailOng}}',
      '{{mensagem}}',
    ],
  },

  // {{nome}}, {{pet}}, {{ong}}, {{motivo}}
  adocaoRecusada: {
    subject: 'Sobre o seu pedido de adoção de {{pet}} — AdotaPet',
    title: 'Pedido de adoção',
    body: [
      'Olá, {{nome}}.',
      'A ONG **{{ong}}** não pôde aprovar o seu pedido de adoção de **{{pet}}**.',
      '{{motivo}}',
      'Não desanime: há muitos outros animais esperando um lar.',
    ],
    button: 'Ver outros animais',
  },

  // {{nome}}, {{pet}}
  petJaAdotado: {
    subject: 'Sobre o seu pedido de adoção de {{pet}} — AdotaPet',
    title: '{{pet}} encontrou um lar',
    body: [
      'Olá, {{nome}}.',
      '**{{pet}}** já foi adotado(a) por outra família. Obrigado pelo carinho!',
    ],
    button: 'Ver outros animais',
  },

  // {{protocolo}}, {{ong}}, {{observacao}}
  denunciaAceita: {
    subject: 'Sua denúncia {{protocolo}} foi aceita — AdotaPet',
    title: 'Denúncia {{protocolo}}',
    body: [
      'Olá!',
      'A ONG **{{ong}}** aceitou sua denúncia e vai acompanhar o caso.',
      '{{observacao}}',
      'Obrigado por proteger os animais. 💛',
    ],
  },

  // {{protocolo}}, {{ong}}, {{observacao}}
  denunciaRecusada: {
    subject: 'Sua denúncia {{protocolo}} foi analisada — AdotaPet',
    title: 'Denúncia {{protocolo}}',
    body: [
      'Olá!',
      'A ONG **{{ong}}** analisou sua denúncia e não poderá atendê-la.',
      '{{observacao}}',
      'Em caso de flagrante, ligue 190 (Polícia Militar).',
    ],
  },

  // {{nome}}, {{pet}}, {{ong}}, {{depois}}
  adotanteDesistencia: {
    subject: 'Desistência registrada: adoção de {{pet}} — AdotaPet',
    title: 'Desistência registrada',
    body: [
      'Olá, {{nome}}.',
      'Registramos a sua desistência da adoção de **{{pet}}** e avisamos a ONG **{{ong}}**.',
      '{{depois}}',
      'Tudo bem mudar de ideia: adoção é um compromisso para a vida toda, e é melhor decidir com calma. Quando quiser, há muitos animais esperando um lar.',
    ],
    button: 'Ver animais para adoção',
  },

  // ---------- ONGs ----------

  // {{nome}}
  ongCadastroRecebido: {
    subject: 'Recebemos o cadastro da sua ONG — AdotaPet',
    title: 'Recebemos seu cadastro',
    body: [
      'Olá, **{{nome}}**!',
      'Recebemos a solicitação de cadastro da sua ONG no AdotaPet. Nossa equipe vai analisar os dados e você receberá um e-mail assim que o cadastro for liberado.',
    ],
  },

  // {{nome}}, {{email}}, {{admin}}
  ongAprovada: {
    subject: 'Sua ONG foi aprovada no AdotaPet! 🎉',
    title: 'Cadastro aprovado!',
    body: [
      'Olá, **{{nome}}**!',
      'O cadastro da sua ONG no AdotaPet foi **aprovado por {{admin}}**.',
      'Você já pode entrar com o e-mail **{{email}}** e a senha que cadastrou para cadastrar seus pets, receber denúncias, aprovar adoções e acompanhar as doações.',
      'Obrigado por fazer parte da nossa rede!',
    ],
    button: 'Entrar no painel da ONG',
  },

  // {{nome}}, {{motivo}}
  ongRecusada: {
    subject: 'Sobre o cadastro da sua ONG no AdotaPet',
    title: 'Cadastro não aprovado',
    body: [
      'Olá, **{{nome}}**.',
      'Não foi possível aprovar o cadastro da sua ONG no AdotaPet.',
      '{{motivo}}',
      'Você pode corrigir os dados e enviar uma nova solicitação.',
    ],
  },

  // {{nome}}, {{admin}}, {{motivo}}
  ongAprovacaoRevogada: {
    subject: 'Aprovação da sua ONG revogada — AdotaPet',
    title: 'Aprovação revogada',
    body: [
      'Olá, **{{nome}}**.',
      'A aprovação da sua ONG no AdotaPet foi revogada por **{{admin}}**.',
      '{{motivo}}',
      'O acesso ao painel foi suspenso e seus pets foram ocultados do site. Para mais informações, responda este e-mail.',
    ],
  },

  // {{adotante}}, {{emailAdotante}}, {{telefoneAdotante}}, {{pet}}, {{mensagem}}
  ongNovoPedido: {
    subject: 'Novo pedido de adoção: {{pet}} — AdotaPet',
    title: 'Novo pedido de adoção',
    body: [
      '**{{adotante}}** quer adotar **{{pet}}**.',
      'Contato: {{emailAdotante}} · {{telefoneAdotante}}',
      '{{mensagem}}',
    ],
    button: 'Analisar no painel da ONG',
  },

  // {{adotante}}, {{emailAdotante}}, {{telefoneAdotante}}, {{pet}}, {{motivo}}
  ongDesistenciaPedido: {
    subject: 'Pedido de adoção cancelado: {{pet}} — AdotaPet',
    title: 'O adotante desistiu do pedido',
    body: [
      '**{{adotante}}** desistiu do pedido de adoção de **{{pet}}** antes da sua análise.',
      '**Motivo:** {{motivo}}',
      'Nenhuma ação é necessária: o pedido saiu da sua lista de pendentes.',
    ],
    button: 'Abrir o painel da ONG',
  },

  // {{adotante}}, {{emailAdotante}}, {{telefoneAdotante}}, {{pet}}, {{motivo}}
  ongDesistenciaAposAprovacao: {
    subject: 'Desistência após aprovação: {{pet}} — AdotaPet',
    title: 'Adoção desfeita pelo adotante',
    body: [
      '**{{adotante}}** desistiu da adoção de **{{pet}}**, que já tinha sido aprovada.',
      '**Motivo:** {{motivo}}',
      'Contato do adotante para combinar a devolução: {{emailAdotante}} · {{telefoneAdotante}}',
      '**{{pet}}** voltou a aparecer como disponível no site. Se o animal ainda não voltou para a ONG, oculte-o no painel até a devolução.',
    ],
    button: 'Abrir o painel da ONG',
  },

  // {{protocolo}}, {{local}}, {{descricao}}
  ongNovaDenuncia: {
    subject: 'Nova denúncia {{protocolo}} — AdotaPet',
    title: 'Nova denúncia {{protocolo}}',
    body: [
      'Uma nova denúncia foi encaminhada para a sua ONG.',
      '**Local:** {{local}}',
      '{{descricao}}',
    ],
    button: 'Aceitar ou recusar no painel',
  },

  // ---------- Administradores ----------

  // {{nome}}, {{email}}, {{cidade}}
  adminNovaOng: {
    subject: 'Nova ONG aguardando aprovação: {{nome}}',
    title: 'Nova ONG aguardando aprovação',
    body: [
      '**{{nome}}** ({{email}}, {{cidade}}) pediu cadastro no AdotaPet.',
    ],
    button: 'Abrir o painel do administrador',
  },

  // {{nome}}, {{admin}}
  senhaAlteradaPeloAdmin: {
    subject: 'Sua senha do AdotaPet foi trocada pela equipe',
    title: 'Sua senha foi trocada',
    body: [
      'Olá, **{{nome}}**!',
      'Um administrador do AdotaPet ({{admin}}) criou uma senha nova para a sua conta. Use a senha que a equipe passou para você e troque-a depois em "Minha conta".',
    ],
    button: 'Entrar no AdotaPet',
    note: 'Se você não pediu ajuda para entrar na sua conta, responda este e-mail ou fale com a nossa equipe imediatamente.',
  },

  // {{nome}}, {{telefone}}, {{cidade}}, {{contato}}, {{detalhes}}
  adminPedidoAjuda: {
    subject: 'Pedido de ajuda para entrar na conta: {{nome}}',
    title: 'Alguém não lembra o e-mail da conta',
    body: [
      '**{{nome}}** ({{telefone}}, {{cidade}}) não lembra o e-mail usado no cadastro.',
      'Contato informado: {{contato}}',
      'Detalhes: {{detalhes}}',
    ],
    button: 'Abrir o painel do administrador',
  },
};

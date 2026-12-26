/** Guias do próprio painel. `go` é a tela que o botão abre; `activate` abre a gaveta de ativação.
 *  `network: true` só aparece para quem tem rede de revendas. */
const s = (title, body, tip) => ({ title, body, tip });

export const PANEL_GUIDES = [
  { slug: 'ativar-tv', category: 'Comece aqui', title: 'Ativar a TV de um cliente', summary: 'Do QR Code na tela até o canal abrindo.', activate: true, steps: [
    s('Instale o DeltaTV na TV', 'Abra a tela Aplicativos, escolha o aparelho e siga o passo a passo.'),
    s('Deixe o app aberto na TV', 'A TV mostra o QR Code e o MAC virtual.'),
    s('Toque em Ativar', 'O botão fica no meio da barra de baixo no celular, ou em "Ativar dispositivo" no computador.'),
    s('Leia o QR Code', 'Toque em "Ler QR Code da TV" e aponte a câmera. O MAC é preenchido sozinho; se preferir, digite.', 'Se a câmera não abrir, libere a permissão do navegador ou use "Foto da galeria".'),
    s('Cadastre o cliente junto', 'Digite o nome do cliente: aparecem WhatsApp, vencimento e valor mensal, e o cadastro sai pronto na mesma hora. Se não quiser cadastrar agora, deixe o nome vazio.'),
    s('Escolha o servidor e o login', 'Selecione o servidor, digite o usuário e a senha do cliente e toque em Ativar.'),
  ] },
  { slug: 'paineis-iptv', category: 'Comece aqui', title: 'Adicionar seus painéis IPTV', summary: 'O DeltaTV renova o cliente no painel quando o Pix é pago.', go: 'paineis', goLabel: 'Abrir Painéis', steps: [
    s('Toque em Adicionar painel', 'Fica no topo de Painéis. Escolha o tipo do seu painel e preencha o acesso uma vez só. A sua conta tem 1 painel incluído; cada painel a mais é pago por mês, e o valor aparece antes de você cadastrar.'),
    s('Marque os DNS dele', 'Na mesma tela, marque quais DNS são desse painel. Para um DNS novo, use "Adicionar DNS neste painel".'),
    s('Teste com um cliente', 'Digite o usuário de um cliente seu e toque em "Ver antes": mostra o vencimento atual sem gastar nada.'),
  ] },
  { slug: 'dns-e-codigo', category: 'Comece aqui', title: 'Cadastrar seu DNS e criar o código', summary: 'Precisa ser feito uma vez antes da primeira ativação.', go: 'codigos', goLabel: 'Abrir DNS e códigos', steps: [
    s('Abra DNS e códigos', 'Fica no menu.'),
    s('Toque em Novo DNS', 'Dê um nome e informe o endereço do seu servidor.', 'Confira se o endereço está completo, com http ou https e a porta quando houver.'),
    s('Crie o código', 'Toque em "Criar código" no DNS cadastrado. Deixe o campo do código vazio para gerar automático.'),
    s('Passe para o cliente', 'No aplicativo ele digita o código, o usuário e a senha.'),
  ] },
  { slug: 'clientes', category: 'Clientes', title: 'Cadastrar e renovar clientes', summary: 'Vencimento, valor mensal e a TV do cliente na mesma lista.', go: 'clientes', goLabel: 'Abrir Clientes e TVs', steps: [
    s('Cadastre o cliente', 'Em Clientes, toque em "Novo cliente" e informe nome, MAC, WhatsApp, vencimento e valor mensal.'),
    s('Renove quando ele pagar', 'Use o botão "Renovar +1 mês" no topo da lista: marque os clientes que pagaram (ou escolha "todos os vencidos da página") e confirme. O vencimento de cada um anda um mês.'),
    s('Acompanhe os vencidos', 'Filtre por "Vencidos" ou "Vencem em 7 dias". A tela inicial também mostra quem está vencido, com atalho para o WhatsApp.'),
    s('Ache rápido', 'Digite o nome ou o MAC na busca do topo e toque no resultado para abrir o cadastro.'),
  ] },
  { slug: 'revendas', category: 'Minha rede', network: true, title: 'Criar revendas e repassar créditos', summary: 'Cadastro direto, link de convite, renovação e repasse.', go: 'revendas', goLabel: 'Abrir Minhas revendas', steps: [
    s('Convide ou cadastre', 'Em Minhas revendas, envie o seu link de convite ou toque em "Cadastrar revenda".'),
    s('Renove cada revenda', 'Cada mês liberado gasta 1 crédito seu.'),
    s('Repasse créditos', 'Use "Repassar créditos" para uma revenda montar a própria rede.', 'Se houver quantidade mínima, a janela de repasse mostra qual é.'),
  ] },
  { slug: 'recebimentos', category: 'Pagamentos', title: 'Escolher onde o seu dinheiro cai', summary: 'Um lugar só para o pagamento dos clientes e da sua rede.', go: 'recebimentos', goLabel: 'Abrir Recebimentos', steps: [
    s('Escolha a conta', 'Em Recebimentos, escolha Mercado Pago ou InfinitePay, preencha os dados e toque em "Salvar recebimento".', 'Essa conta vale para a renovação pelo WhatsApp, o "Cobrar na TV" e a renovação pelo app.'),
    s('Coloque os preços', 'Os preços de cada período ficam em WhatsApp, no quadro Renovação pelo WhatsApp.'),
    s('Se você é Master', 'Marque "Minha rede também paga nesta conta" para receber tudo no mesmo lugar, ou desmarque para a rede pagar em outra conta ou na sua chave Pix.', 'Com chave Pix, confira o dinheiro antes de confirmar. Mercado Pago e InfinitePay confirmam sozinhos.'),
    s('Tenha saldo de créditos', 'A liberação de quem é da sua rede sai quando você tem créditos para entregar.'),
  ] },
  { slug: 'controle-remoto-tv', category: 'TVs', title: 'Controlar a TV do cliente pelo painel', summary: 'Atualizar catálogo, limpar cache e enviar mensagem sem ligar para o cliente.', go: 'clientes', goLabel: 'Abrir Clientes e TVs', steps: [
    s('Abra Clientes e TVs', 'Cada linha mostra o cliente, o vencimento e a TV dele: online ou offline e o que está assistindo.'),
    s('Toque em "Ações" na linha do cliente', 'O menu reúne editar o cliente e tudo o que dá para fazer na TV dele. "Excluir" apaga o cliente, a lista da TV e o aparelho de uma vez. No celular ele abre sempre dentro da tela.'),
    s('Atualizar catálogo', 'A TV baixa de novo os filmes, séries e canais do servidor. Use quando o cliente disser que não aparece um conteúdo novo.'),
    s('Limpar cache da TV', 'Apaga as cópias guardadas no aparelho (imagens, capas, informações dos filmes). Use quando algo aparece desatualizado ou travado.', 'Os comandos chegam em poucos segundos com a TV ligada e o app aberto. TV desligada recebe quando ligar, por alguns minutos.'),
    s('Enviar mensagem', 'Escreva de 3 a 180 caracteres. O texto aparece na tela da TV, útil para avisar de vencimento ou manutenção.'),
  ] },
  { slug: 'resetar-app-tv', category: 'TVs', title: 'Apagar a lista ou resetar o app da TV', summary: 'Para trocar de cliente, resolver erro de login ou começar do zero.', go: 'clientes', goLabel: 'Abrir Clientes e TVs', steps: [
    s('Escolha o que fazer', 'Em "Ações" há duas opções parecidas. "Apagar lista" tira a lista da sua revenda daquela TV. "Resetar app da TV" apaga os dados do aplicativo no aparelho.'),
    s('Apagar lista', 'A TV é avisada na hora e volta para a tela de login. Informe o motivo, que fica registrado.'),
    s('Resetar app da TV', 'Apaga listas, sessões, favoritos e cache do aparelho. A TV abre a tela de login e busca a lista de novo. Não apaga nada do seu servidor.', 'Funciona até com a TV sem lista, vencida ou cancelada, porque a TV fica sempre conectada pelo MAC.'),
    s('Suba a lista de novo', 'Ative de novo a TV (botão Ativar). Ela busca a lista sozinha, sem precisar reabrir o app. Pode mandar uma mensagem para testar.'),
    s('Quem não aparece', 'Escolha "Incluir TVs removidas" no filtro para ver TVs sem lista e ainda poder resetar ou mandar mensagem.'),
  ] },
  { slug: 'comunicado-tvs', category: 'TVs', title: 'Avisar todas as TVs de uma vez (comunicado)', summary: 'Ideal para avisar manutenção ou mudança de servidor.', go: 'comunicado', goLabel: 'Abrir Comunicado', steps: [
    s('Abra Comunicado', 'Em cima aparece quantas TVs serão alcançadas. Só entram as TVs da sua conta, nunca as das revendas abaixo de você.'),
    s('Escreva a mensagem', 'De 3 a 180 caracteres, direta e curta. Ex.: "Manutenção hoje às 22h. O serviço pode oscilar por alguns minutos."'),
    s('Escolha o prazo', '10 minutos entrega só para as TVs ligadas agora. 1, 6 ou 24 horas também entrega às TVs que ligarem dentro desse tempo.', 'Para manutenção, 1 hora costuma bastar: a mensagem não aparece depois que o problema passou.'),
    s('Confirme o envio', 'Toque em "Enviar comunicado" e confirme. Você tem até 6 envios a cada 10 minutos.'),
    s('Acompanhe', 'Em "Envios recentes" veja quantas TVs já exibiram e quantas aguardam. "Cancelar pendentes" impede que chegue às TVs que ainda não receberam. "Excluir" apaga uma, e "Limpar mensagens" apaga todas.'),
  ] },
  { slug: 'saude-da-dns', category: 'TVs', title: 'Ver a saúde do seu DNS', summary: 'Saiba se o servidor está online, lento ou fora do ar.', go: 'codigos/saude', goLabel: 'Abrir Saúde da DNS', steps: [
    s('Abra DNS e códigos › Saúde da DNS', 'Cada servidor seu aparece com a situação: Online, Lento ou Fora do ar. A tela se atualiza sozinha a cada 30 segundos.'),
    s('Leia a latência e a disponibilidade', 'A latência é o tempo de resposta. A disponibilidade mostra a porcentagem de tempo online nas últimas 24 horas, 7 e 30 dias.'),
    s('Veja o último erro', 'Mostra o motivo da falha mais recente (por exemplo, tempo esgotado). Ajuda a explicar o problema ao dono do servidor.'),
    s('Histórico', 'Em "Ações > Histórico" veja quando o servidor caiu e voltou.', 'Se vários clientes reclamarem ao mesmo tempo, confira aqui antes de mexer nas TVs.'),
    s('Mudou o endereço do DNS?', 'Ao editar o endereço, as TVs são avisadas e passam a usar o novo na hora, sem o cliente refazer nada.'),
  ] },
  { slug: 'falar-com-quem-cuida', category: 'Suporte', title: 'Pedir ajuda para a revenda de cima', summary: 'Chat, WhatsApp ou Telegram com seu nome e e-mail já preenchidos.', go: 'suporte', goLabel: 'Abrir Suporte', steps: [
    s('Abra Suporte', 'No topo aparece o cartão "Falar com" e o nome de quem cuida da sua revenda.'),
    s('Escolha o canal', '"Chat do painel" abre a conversa aqui mesmo, no canto da tela. "Chamar no WhatsApp" e "Chamar no Telegram" abrem a conversa direto, sem você ver ou digitar número.'),
    s('Já vai identificado', 'No WhatsApp a mensagem já sai com seu nome, e-mail e identificação. No Telegram o texto é copiado: é só colar na conversa.', 'Só aparecem os canais que a revenda de cima configurou. Se não houver nenhum, abra um chamado.'),
  ] },
  { slug: 'configurar-contatos-rede', category: 'Minha rede', network: true, title: 'Configurar os contatos de suporte da sua rede', summary: 'Libere WhatsApp e Telegram para as revendas abaixo de você.', go: 'conta', goLabel: 'Abrir Configurações', steps: [
    s('Abra Configurações', 'Procure o cartão "Contatos de suporte da minha rede" e toque em Editar.'),
    s('Informe os contatos', 'WhatsApp com DDD e o usuário do Telegram (ex.: @minhaloja). Deixe vazio para desligar um canal.'),
    s('Pronto', 'As revendas abaixo de você passam a ver os botões no Suporte. O número e o usuário não aparecem para elas: o botão só abre a conversa.', 'O chat do painel está sempre disponível, sem configurar nada.'),
  ] },
  { slug: 'chat-da-rede', category: 'Minha rede', network: true, title: 'Atender as revendas pelo Chat da rede', summary: 'Veja quem escreveu, responda e receba avisos de mensagem.', go: 'suporte', goLabel: 'Abrir Suporte', steps: [
    s('Abra Suporte > Chat da rede', 'A lista mostra suas revendas diretas. Quem mandou mensagem aparece primeiro, com a quantidade de mensagens novas e um trecho do que ele escreveu.'),
    s('Responda', 'Toque em Responder (ou Conversar). A conversa abre no canto da tela e você continua usando o painel. Use a busca para achar uma revenda pelo nome.'),
    s('Ative as notificações', 'No cartão "Avisos de mensagem", toque em Ativar notificações e permita no navegador. Quando uma revenda escrever, você recebe notificação e som, e o menu Suporte ganha uma bolinha vermelha com o número.', 'Os avisos funcionam com o painel aberto no navegador, mesmo em outra aba ou minimizado. Com o painel fechado não há aviso.'),
    s('Ajuste o som', 'Use "Som: ligado/desligado" e "Testar som". Se o navegador bloqueou as notificações, clique no cadeado ao lado do endereço e libere "Notificações".'),
  ] },
  { slug: 'conta-propria', category: 'Minha rede', network: true, title: 'Conta própria da DeltaTV (sem mensalidade e sem créditos)', summary: 'Como o dono da plataforma usa o Revenda Pro sem pagar.', steps: [
    s('Quem marca', 'Só o Superadmin, em Admin > Revenda Pro > conta do Master do topo > "Marcar como minha conta".'),
    s('O que muda', 'A conta fica com o painel sempre ativo, sem mensalidade e sem créditos. Ela cria e renova as revendas abaixo de graça.'),
    s('Quem está abaixo', 'As revendas abaixo pagam a renovação e compram créditos pelos meios de pagamento da DeltaTV (Pix da plataforma ou o recebimento da rede), e o sistema libera na hora.', 'Para voltar ao normal, desmarque: a conta ganha 30 dias para pagar a mensalidade.'),
  ] },
  { slug: 'gerenciar-revendas', category: 'Minha rede', network: true, title: 'Gerenciar as revendas da sua rede', summary: 'Busca, detalhes, anotações, suspensão e senha.', go: 'revendas', goLabel: 'Abrir Minhas revendas', steps: [
    s('Ache rápido', 'Use a barra de busca (nome, e-mail ou WhatsApp) e o filtro de situação: ativas, em teste, vencidas, desativadas ou suspensas.'),
    s('Veja os detalhes', 'Em Ações > Ver detalhes: saldo de créditos, clientes, aparelhos e quantas revendas ela tem abaixo.'),
    s('Converse com ela', 'Ações > Conversar no chat abre a conversa no canto da tela. "Chamar no WhatsApp" abre a conversa com uma mensagem pronta.'),
    s('Edite e anote', 'Ações > Editar dados e anotação: mude o nome e o WhatsApp e guarde uma anotação só sua (ex.: "paga todo dia 5").'),
    s('Suspenda quem não pagou', 'Ações > Suspender tira o acesso da revenda e dos clientes dela. Reative quando ela pagar. Só você reativa o que você suspendeu.'),
    s('Esqueceu a senha?', 'Ações > Redefinir senha: você define uma nova, ela é desconectada de todos os aparelhos e entra com a nova.', 'Combine a senha por uma conversa segura, nunca em grupo.'),
  ] },
  { slug: 'painel-e-creditos', category: 'Pagamentos', title: 'Renovar o painel e comprar créditos', summary: 'O que fazer antes do vencimento.', go: 'creditos', goLabel: 'Abrir pagamentos', steps: [
    s('Olhe a data no topo', 'Verde: longe. Amarelo: faltam até 7 dias. Vermelho: faltam 3 dias ou menos. No dia, pisca.'),
    s('Toque na data', 'Ela abre a tela de renovação ou de créditos.'),
    s('Pague o seu painel', 'Em "Pagar meu painel" escolha os meses e pague a quem está logo acima de você. O Master do topo paga a mensalidade. O painel libera quando o pagamento é confirmado.'),
    s('Créditos são para a sua rede', 'Em "Comprar créditos" você compra de quem está acima (pelo mesmo valor de renovação) e usa só para criar e renovar as revendas abaixo de você. Crédito não renova o seu próprio painel.'),
    s('Se vencer', 'O painel ainda funciona por 3 dias. Depois é desativado e os clientes perdem o acesso até renovar.'),
  ] },
  { slug: 'instalar-no-celular', category: 'Painel', title: 'Instalar o painel no celular', summary: 'Abra o painel como um aplicativo.', steps: [
    s('Android', 'No Chrome, abra o menu do navegador e escolha "Instalar app" ou "Adicionar à tela inicial".'),
    s('iPhone', 'No Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".'),
  ] },
  { slug: 'conta-e-suporte', category: 'Painel', title: 'Trocar a senha e pedir suporte', summary: 'Segurança da conta e chamados.', go: 'suporte', goLabel: 'Abrir Suporte', steps: [
    s('Troque a senha', 'Em Configurações, toque em "Trocar senha". A nova precisa ter pelo menos 8 caracteres.'),
    s('Abra um chamado', 'Em Suporte, toque em "Abrir chamado" e conte o que aconteceu. Quem está acima de você na rede não vê.'),
  ] },
];

/** Guias antigos do servidor, escritos para o painel do parceiro: os de cima os substituem. */
export const PARTNER_ONLY = new Set(['primeiros-passos', 'criar-codigos', 'gestao-de-ativacoes', 'faturas-e-pagamentos', 'seguranca-do-perfil', 'estudio-visual', 'roku-white-label-login', 'configurar-servidores']);

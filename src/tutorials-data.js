/** Guias do próprio painel. `go` é a tela que o botão abre; `activate` abre a gaveta de ativação.
 *  `network: true` só aparece para quem tem rede de revendas. */
const s = (title, body, tip) => ({ title, body, tip });

export const PANEL_GUIDES = [
  { slug: 'ativar-tv', category: 'Comece aqui', title: 'Ativar a TV de um cliente', summary: 'Do QR Code na tela até o canal abrindo.', activate: true, steps: [
    s('Instale o DeltaTV na TV', 'Abra a tela Aplicativos, escolha o aparelho e siga o passo a passo.'),
    s('Deixe o app aberto na TV', 'A TV mostra o QR Code e o MAC virtual.'),
    s('Toque em Ativar', 'O botão fica no meio da barra de baixo no celular, ou em "Ativar dispositivo" no computador.'),
    s('Leia o QR Code', 'Toque em "Ler QR Code da TV" e aponte a câmera. O MAC é preenchido sozinho; se preferir, digite.', 'Se a câmera não abrir, libere a permissão do navegador ou use "Foto da galeria".'),
    s('Escolha o servidor e o login', 'Selecione o servidor, digite o usuário e a senha do cliente e toque em Ativar.'),
  ] },
  { slug: 'dns-e-codigo', category: 'Comece aqui', title: 'Cadastrar seu DNS e criar o código', summary: 'Precisa ser feito uma vez antes da primeira ativação.', go: 'codigos', goLabel: 'Abrir DNS e códigos', steps: [
    s('Abra DNS e códigos', 'Fica no menu.'),
    s('Toque em Novo DNS', 'Dê um nome e informe o endereço do seu servidor.', 'Confira se o endereço está completo, com http ou https e a porta quando houver.'),
    s('Crie o código', 'Toque em "Criar código" no DNS cadastrado. Deixe o campo do código vazio para gerar automático.'),
    s('Passe para o cliente', 'No aplicativo ele digita o código, o usuário e a senha.'),
  ] },
  { slug: 'clientes', category: 'Clientes', title: 'Cadastrar e renovar clientes', summary: 'Vencimento, valor mensal e cobrança pelo WhatsApp.', go: 'clientes', goLabel: 'Abrir Clientes', steps: [
    s('Cadastre o cliente', 'Em Clientes, toque em "Novo cliente" e informe nome, MAC, WhatsApp, vencimento e valor mensal.'),
    s('Renove quando ele pagar', 'Use "+1 mês" no cliente: o vencimento anda um mês.'),
    s('Acompanhe os vencidos', 'Filtre por "Vencidos" ou "Vencem em 7 dias". A tela inicial também mostra quem está vencido, com atalho para o WhatsApp.'),
    s('Ache rápido', 'Digite o nome ou o MAC na busca do topo e toque no resultado para abrir o cadastro.'),
  ] },
  { slug: 'revendas', category: 'Minha rede', network: true, title: 'Criar revendas e repassar créditos', summary: 'Cadastro direto, link de convite, renovação e repasse.', go: 'revendas', goLabel: 'Abrir Minhas revendas', steps: [
    s('Convide ou cadastre', 'Em Minhas revendas, envie o seu link de convite ou toque em "Cadastrar revenda".'),
    s('Renove cada revenda', 'Cada mês liberado gasta 1 crédito seu.'),
    s('Repasse créditos', 'Use "Repassar créditos" para uma revenda montar a própria rede.', 'Se houver quantidade mínima, a janela de repasse mostra qual é.'),
  ] },
  { slug: 'recebimentos', category: 'Minha rede', network: true, title: 'Receber pagamentos das suas revendas', summary: 'Configure sua forma de recebimento e confirme os pedidos.', go: 'recebimentos', goLabel: 'Abrir Recebimentos', steps: [
    s('Escolha como receber', 'Em Recebimentos, escolha sua chave Pix, Mercado Pago ou InfinitePay, conforme o que aparecer para você.'),
    s('Confira os pedidos', 'Com chave Pix, confira o dinheiro na sua conta antes de confirmar. Mercado Pago e InfinitePay confirmam sozinhos.'),
    s('Tenha saldo de créditos', 'A liberação de quem comprou sai quando você tem créditos para entregar.'),
  ] },
  { slug: 'painel-e-creditos', category: 'Pagamentos', title: 'Renovar o painel e comprar créditos', summary: 'O que fazer antes do vencimento.', go: 'creditos', goLabel: 'Abrir pagamentos', steps: [
    s('Olhe a data no topo', 'Verde: longe. Amarelo: faltam até 7 dias. Vermelho: faltam 3 dias ou menos. No dia, pisca.'),
    s('Toque na data', 'Ela abre a tela de renovação ou de créditos.'),
    s('Pague', 'Escolha os meses ou a quantidade, toque em Pagar e siga as instruções. O painel libera quando o pagamento é confirmado.'),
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

# Flor de Lótus — instruções para continuar

## Decisão do usuário

O usuário reafirmou explicitamente: “pode publicar, não precisa perguntar toda vez, já faz o push direto toda vez que terminar”. Fazer push das alterações concluídas e verificadas deste site para `origin/main`, inclusive nas correções seguintes, sem pedir nova confirmação. Esta é a preferência atual e prevalece sobre proibições antigas de deploy nos documentos anteriores; somente uma nova restrição explícita do usuário muda essa orientação. O push aciona a publicação automática na Vercel; execute as verificações apropriadas antes de enviar. Preserve alterações remotas e não faça force-push.

A stack escolhida para a próxima fase é **Next.js com TypeScript**, usando React e App Router. O usuário pretende melhorar bastante o site e o painel em novos chats. Não retome a proposta de Django/Python como stack principal. A migração completa ainda não foi implementada: os arquivos HTML/JS/CSS e o servidor Python atuais são referência funcional a preservar durante a transição.

Leia `CONTINUAR-NEXTJS.md` antes de alterar a arquitetura. Use o checkout existente; tarefas Codex já são isoladas. Não crie um Git worktree sem solicitação explícita. Há alterações e arquivos novos ainda não commitados de trabalhos anteriores: inspecione `git status`, preserve-os, não execute reset/clean e não sobrescreva dados em `.local/`.

## Requisitos de negócio já definidos

- Site e administração em português brasileiro, valores em reais.
- Cadastrar cada quarto físico (nome/número único), tipo, capacidade, diária e disponibilidade para venda. A quantidade de quartos deriva dos cadastros.
- Tipos: solteiro, casal, casal + 1 e família.
- Administrador cadastra pacotes (Réveillon, Carnaval, Natal etc.) com período, quantidade de noites e preço total por quarto. Diferenciar dias e noites; 5 dias podem significar 4 noites. Não inventar valores reais.
- **Decisão explícita:** administrador confirma as reservas; reservas pendentes já bloqueiam as datas. Cancelamento libera as noites. Não adicionar confirmação automática/pagamento sem nova decisão do usuário.
- Calendário dinâmico por quarto. Entrada inclusiva, saída exclusiva: saída e nova entrada podem ocorrer no mesmo dia.
- Impedir sobreposição no servidor/banco inclusive com solicitações simultâneas. O total deve ser calculado no servidor e preservado na reserva após alterações de tarifas.
- Banco compartilhado e persistente, autenticação administrativa e dados de hóspedes protegidos. Não tratar localStorage como banco de reservas.
- Reservas pelo WhatsApp/telefone precisam ser registradas no sistema para afetar o calendário; envio de mensagens não é reserva automática.

## Ambiente

Node.js 24 e npm estão disponíveis. Cache npm gravável: `/workspace/shared/npm-cache`; use `npm --cache /workspace/shared/npm-cache ...` nesta máquina, pois o cache padrão em `/home/agent/.npm` não foi gravável.

Uma aplicação de verificação **separada do site** está em `/workspace/shared/flor-de-lotus-next-check`, com Next.js/React/TypeScript e lockfile. Consulte esse diretório e o documento de continuidade para os comandos e versões. Ela comprova a ferramenta; não é o site migrado. Caso não exista numa nova máquina, siga as instruções salvas do ambiente para recriá-la.

No projeto migrado, use versões explícitas e lockfile, `npm ci` para reprodução e scripts de desenvolvimento, build e typecheck. Não use instalação global como dependência do projeto. Não introduza um provedor de banco ou autenticação pago/external sem necessidade; escolha e documente persistência conforme a hospedagem real, sem inventar credenciais.

Nunca publique segredos em código, logs ou chat. `ADMIN_PASSWORD` é requisito somente do servidor Python legado enquanto ele for usado. Não use `NEXT_PUBLIC_` para segredos. Publicar o ambiente Codex não publica um site na internet.

## Atualização: Supabase autorizado

O usuário escolheu o projeto Supabase `asojfispuomhbfapqdmi` na conexão MCP Zilter2. A API padrão agora usa Supabase Postgres/Auth; não retorne à ponte Python como backend de produção. Leia o estado mais recente em README.md e CONTINUAR-NEXTJS.md. A conta administrativa inicial é autorizada pelo UUID em `lotus_private.admin_users`; a senha não está versionada. Preserve os dados locais e remotos. Não trate o Supabase Auth como permissão administrativa automática. Execute as verificações de banco com rollback ou dados sintéticos identificados, sem limpar tabelas inteiras de produção.

## Conteúdo editável do site

O painel `/admin` tem a aba **Editar site**, implementada em `admin-site.js`. O conteúdo é persistido no documento privado `lotus_private.site_content` (API pública de leitura editorial `lotus_site_api`) e aplicado no servidor por `src/lib/site-content.ts`, com validação descrita em `site-content-schema.ts`. O JSON `site-content-defaults.json` é somente o conteúdo inicial/fallback; após a primeira publicação, editar apenas textos/imagens de `index.html` não substitui o conteúdo salvo no painel. Preserve as publicações e o histórico; não resemeie nem sobrescreva o documento com os defaults. As imagens/vídeos enviados pelo editor ficam no bucket público `lotus-site`, com escrita administrativa por URL assinada. Os quartos continuam no editor e banco próprios. Veja README.md e `database/site-content.sql` para persistência, limites e testes.

## Reserva por categoria e preços por ocupação

O hóspede escolhe categoria, datas, hóspedes e preferência de andar (sem preferência/térreo/superior). A opção `sem_preferencia` em `/api/availability` consulta os dois andares pela cotação autoritativa existente e reúne as ofertas. A seleção da categoria fixa o andar real da oferta na solicitação; nunca enviar `sem_preferencia` para a criação da reserva. Não escolhe unidade física. Novas reservas por categoria fazem um bloqueio de estoque provisório e privado; o proprietário atribui a unidade pelo botão **Definir quarto**, antes de confirmar. Não mostrar esse bloqueio como uma escolha do hóspede. Preservar a constraint de exclusão e o total originalmente cotado.

O preço público agora vem de `lotus_private.occupancy_rates`, por andar, 1–6 hóspedes e período, editável em **Diárias e temporadas**. Não voltar a usar `rooms.price` como tarifa pública. O usuário autorizou preços iniciais ativos de R$ 100 por pagante/noite: single R$ 100, duplo R$ 200, triplo R$ 300, quádruplo R$ 400, quíntuplo R$ 500 e seis pessoas R$ 600, inicialmente nos dois andares. O proprietário pode alterar por andar e período em Diárias e temporadas. A aplicação inicial está em `database/initial-occupancy-starting-prices.sql` e preserva preços reais que o proprietário já tiver alterado. O catálogo mostra “a partir de” e explica variação por temporada/ocupação/andar. Não inventar os outros preços. Fontes: `database/occupancy-rates.sql`, `database/category-bookings.sql`.

## Adultos, crianças e quartos

O seletor compartilhado separa adultos (18+) e crianças (0–17) por quarto e exige as idades na entrada. **Decisão explícita:** crianças de até 5 anos não pagam, mas TODAS contam na lotação. A tarifa usa adultos + crianças a partir de 6 anos. Nunca subtrair crianças isentas da capacidade física. Dados autoritativos passam pelo JSON `party`; o servidor recalcula total, lotação e pagantes. Múltiplos quartos são reservados atomicamente e vinculados por `booking_group`, com atribuição de cada unidade pelo proprietário. Fonte: `database/party-bookings.sql`; testes sintéticos em rollback: `database/test-party-bookings.sql`.

## Galeria e ícones de comodidades

As galerias da home e do catálogo usam `room-modal.css` e o catálogo local de SVGs em `room-amenities.js`. O proprietário escolhe os destaques (`features`, até 16) e as comodidades (`amenities`, até 32) em **Conteúdo dos quartos**. São listas independentes por apresentação; uma lista vazia é intencional e não deve ser reposta por fallback. `amenities=null` mantém a leitura dos detalhes antigos. Fotos, miniaturas e indicadores usam o álbum real, sem opções de refeições ou taxas de café. O usuário confirmou café da manhã incluso, adicionado uma vez aos destaques pela migração `database/room-amenity-icons.sql`. Ícones de elevador, aquecimento e outros ficam disponíveis para escolha, sem presumir que estejam presentes em todos os quartos.

## Idiomas públicos

`site-language.js` / `site-language.css` e `site-translations.json`: português padrão, inglês, espanhol (`es`) e hebraico (`he`). O widget Google Translate foi substituído por traduções locais após falhar no site público. Não reintroduzir a dependência, os cookies ou as permissões de CSP do Google Translate. O seletor de idioma deve aparecer SOMENTE na home, à direita de Contato/abaixo de Minha Conta e no menu móvel. No celular, a bandeira fica à direita da logo no lugar de Reservar quando a página está no topo. Após rolar, Reservar aparece nesse lugar; o seletor continua no menu móvel. As demais páginas públicas continuam carregando o mecanismo e aplicando o idioma salvo, mas não criam seletor; `legacy-page.ts` injeta os assets nas outras páginas públicas, exceto `/admin` e `/minha-conta`. Preferência local `lotus-language`; dicionário carregado do próprio site; retorno ao português sem reload. Novos textos editoriais precisam receber versões no JSON; na ausência delas, preservar o português. A tradução não grava no CMS nem altera valores dos formulários. A aplicação observa conteúdo dinâmico, guarda os originais e mantém RTL em hebraico. Teste com traduções reais, sem provedor simulado: `scripts/test-site-language-browser.py`.

## Reservas em lote

A aba Reservas tem seleção múltipla em `admin-bulk-bookings.js`, carregado antes de `admin.js`. A seleção persiste nas atualizações; o refresh automático pausa enquanto há uma ação em andamento. `POST /api/bookings/bulk` / `database/bulk-bookings.sql` permitem confirmar somente pendentes com unidade atribuída, cancelar pendentes/confirmadas (mesmo sem unidade) e excluir definitivamente somente canceladas, até 100 IDs. A exclusão é iniciada pelo proprietário no painel, com confirmação; não executar sobre dados reais como teste. Toda a operação é atômica e exige `lotus_private.is_admin()` com sessão válida. Testes de banco sempre em rollback e fixtures sintéticas.

## Filtro do catálogo público

Antes de buscar, mostrar todas as apresentações. Após uma consulta válida, `reservas.js` mostra somente categorias com oferta retornada para datas/andar/composição. Família aparece nas buscas a partir de quatro pessoas no mesmo quarto; quatro ou cinco pessoas exibem apenas Família; com uma ou duas pessoas, mostrar somente Standard (`duplo`) e Superior (`triplo`); com três pessoas, mostrar somente Triplo Standard e Triplo Superior; a lotação usa adultos + todas as crianças, por quarto (não a soma da solicitação). Sem correspondências, mostrar somente o aviso de indisponibilidade, sem cartões incompatíveis. Testes: `scripts/test-room-filters-browser.py` e `scripts/test-category-booking-browser.py`.

## Conta Google nas reservas

O usuário removeu a vinculação manual do painel administrativo. Não reintroduzir “Vincular conta Google”, o diálogo ou orientações para o proprietário fazer esse vínculo. Reservas públicas exigem autenticação e já vinculam a conta Google na mesma transação de criação. Preservar os vínculos existentes e esse fluxo automático.

## Organização do histórico de reservas

Na aba Reservas, manter três painéis nesta ordem: pendentes, confirmadas e canceladas. As confirmadas são ordenadas pelo número no nome do quarto (ordem numérica, inclusive nomes como “Quarto 2”), depois nome/entrada/ID; unidades ainda não atribuídas ficam ao final. Usar cópias das listas, sem alterar o estado recebido. Seleção global e seleção de cada tabela são independentes e preservam seleções nos outros painéis. Bloqueios permanecem disponíveis em uma seção recolhível identificada, sem contar como reservas confirmadas. Testes: `scripts/test-booking-panels-browser.py` e `scripts/test-bulk-bookings-browser.py`.

## Excursões e relatórios

`/grupos` é a exceção explícita à reserva por categoria: o organizador escolhe quartos físicos dos dois andares e informa participantes por quarto. Não alterar a regra das reservas individuais. `database/excursions.sql` cria solicitações atômicas pendentes com vínculo Google, idempotência e capacidade/cotação autoritativas. Nomes acessíveis somente ao organizador com sessão viva ou administrador; não persistir dados pessoais no localStorage. A aba Grupos e excursões confirma/cancela grupos e gera lista privada para impressão/PDF somente após confirmação.

`database/reports.sql` e `admin-reports.js` separam valor das reservas confirmadas (por entrada) de recebimentos manuais (pela data do dinheiro recebido). Registrar recebimento não cobra nem confirma a reserva. Anulação preserva histórico; reservas com recebimentos vinculados são preservadas por FK. Início da operação é configurável, não remove testes; nenhum dado existente foi apagado. Testes SQL sempre BEGIN/ROLLBACK. Estudo HQBeds em `docs/integracao-hqbeds.md`: API ainda não validada, nenhuma sincronização ativa.

## Andares dos quartos físicos

Distribuição confirmada pelo usuário: térreo 1–7 e 16–19; superior 8–15. O quarto 19 foi reativado pelo usuário (térreo, até 5 pessoas); agora são 19 quartos ativos. A ativação posterior está em `database/activate-room-19.sql`. Correção em `database/correct-room-floors.sql`, inclusive os rótulos de andar das excursões ativas já vinculadas às unidades, preservando valores, datas, capacidade e atribuição. A interface lê esse cadastro; não usar faixas antigas nem inferir o andar pelo ID do banco.

Capacidades atuais: quartos 1–14 até 3 pessoas; 15 e 19 até 5; 16 e 17 até 2; 18 até 4. Total 60 vagas, 19 quartos ativos. Excursões permitem até 19 unidades na mesma solicitação. `database/update-room-capacities.sql` preserva reservas já existentes e suas cotações. Capacidade maior exige consulta pelo WhatsApp, sem permitir exceder automaticamente o cadastro.

## Calendário administrativo por apartamento

`admin-calendar.js` / `admin-calendar.css` implementam a aba **Calendário de reservas**: datas em colunas e unidades em linhas com ordem numérica, número e andar (Standard/térreo ou superior). Abre em hoje, no horário da Bahia, por 14 dias; mês e período inclusivo configuráveis até 93 dias, qualquer mês passado/futuro. Noites da reserva continuam com saída exclusiva. Confirmadas verdes, pendentes sempre amarelas (mesmo com período passado), estadias confirmadas encerradas vermelhas (`end <= hoje`), bloqueios cinza; canceladas não aparecem. Unidades provisórias de reservas ainda não atribuídas são identificadas por tracejado e “A definir”, sem apresentar isso como atribuição final. Clique abre detalhes e o fluxo existente de Definir quarto. Atualização automática usa o `/api/admin` privado existente a cada 15 segundos e preserva filtros, edições e rolagem. Não persistir nomes de hóspedes no armazenamento do navegador. Teste com API sintética: `scripts/test-admin-calendar-browser.py`.

## Ordem do menu administrativo e controles do editor

`admin-menu.js` oferece **Organizar menu ↕**, com números de posição e setas para os 14 tópicos. Move os botões existentes para preservar seus eventos e salva a ordem compartilhada no banco privado `lotus_private.admin_ui_settings`; `/api/admin-menu` GET/PUT exige administrador, revisão e sessão válida. Não usar armazenamento local como única persistência. Migração `database/admin-menu-order.sql`; contrato em rollback `database/test-admin-menu-order.sql`, navegador `scripts/test-admin-menu-browser.py`. Novos tópicos exigem atualizar a lista permitida no dispatcher. Restauração padrão é rascunho até Salvar ordem.

O usuário removeu os botões **Histórico de publicações** e **Descartar alterações e recarregar** de Editar site. Não reintroduzir esses controles. Preservar histórico automático no servidor, publicação, prévia e rascunhos. Teste direcionado: `node scripts/test-site-editor.mjs --editor-controls-only`.

Em 27/10/2026 o usuário autorizou explicitamente a limpeza das reservas de teste: foram removidas 26 reservas e 1 excursão, com vínculos, participantes e notificações. Quartos, tarifas, contas e conteúdo foram preservados. Não reintroduzir essas reservas nem executar novas limpezas sem novo pedido explícito; testes continuam sintéticos e em rollback.

## Seis categorias por andar

Ordem pública e do editor: `duplo` (Standard/térreo), `triplo` (Standard Superior, slug legado preservado), `triplo-standard`, `triplo-superior`, `familia` (térreo) e `familia-superior`. `database/six-room-categories.sql` amplia os blocos editoriais, mantém mídia/conteúdo existente, cria as variantes superiores com mídia atual como ponto de partida e separa o matching por andar/capacidade. As variantes compartilham o estoque físico e a constraint de exclusão; não criar unidades ou tarifas duplicadas. As duas famílias aparecem na busca a partir de 4 pessoas por quarto, conforme a correção solicitada pelo usuário; os limites físicos e a disponibilidade continuam sendo validados pelo servidor. Novos ícones, fotos e descrições ficam editáveis em Conteúdo dos quartos. A home destaca somente Standard (`duplo`) e Triplo Standard (`triplo-standard`), usando fotos e conteúdo dos respectivos cadastros; o catálogo exibe seis opções antes da busca. Preservar os slugs antigos para vínculos e reservas; famílias superiores ativas antigas são migradas para o slug específico sem mudar cotação/unidade/datas. Contrato SQL em rollback: `database/test-six-room-categories.sql`.

## Decoração romântica

`romance` no documento editorial aparece somente em `/quartos#decoracao-romantica` e `/reservas`, após as acomodações. Não renderizar na home. A prévia do painel abre a página de quartos. Posições antigas de romance na ordem da home são retiradas na leitura, preservando o cadastro e as fotos; blocos extras antigos após romance passam para após rooms. `romance-content.ts`, `romance.css` e `romance.js` exibem a experiência somente com `visible=true` e pelo menos uma foto cadastrada. Nunca reaproveitar fotos comuns nem gerar decoração fictícia para preencher esse bloco. O cadastro inicial está desativado e vazio; publicações anteriores são ampliadas em memória sem sobrescrever conteúdo. Primeira foto = principal; botão **Usar como principal** e ordem reutilizam a lista do CMS. WhatsApp deriva de branding e mantém a mensagem editável. Sem nova categoria, unidade, tarifa ou regra de reserva. Teste isolado: `node scripts/test-site-editor.mjs --romance-only`.

## Pescadores e grupos de pesca

`fishing` no documento editorial alimenta `#pescadores` na home por `fishing-content.ts` e `fishing.css`. Só renderizar com `visible=true` e fotos próprias cadastradas; não usar imagens genéricas/geradas nem fotos de outras seções. Primeira foto é principal, com o mesmo upload/recorte e botão **Usar como principal** do CMS. Default após quartos, junto do destaque de grupos; ordem editável. WhatsApp deriva de branding, mensagem editável; Organizar meu grupo aponta para `/grupos`. Diferencial confirmado: freezer para guardar os peixes durante a estadia. Não inventar capacidade, exclusividade, preço, limpeza/preparo/transporte, passeios ou equipamentos. Sem alterações nas reservas. Teste: `node scripts/test-site-editor.mjs --fishing-only`.

## Faixa de pacotes e decoração

No catálogo, `#catalog-offers` agrupa pacotes à esquerda e decoração à direita, em largura total (grid-column 1/-1) após `#rooms`. `catalog-offers.css` é carregado depois de romance.css para definir o enquadramento. Abaixo de 901 px os painéis se empilham; se um estiver ausente/oculto, o outro ocupa toda a faixa. Sem conteúdo, a faixa desaparece por CSS :has. Preservar os IDs usados por reservas.js e romance.js e o carregamento dinâmico de pacotes. Teste: `node scripts/test-site-editor.mjs --romance-only`.

A vitrine `#catalog-offers` agora usa cabeçalho centralizado e cards equivalentes (desktop >1024 px), com imagens principais 3:2, fontes Playfair/Poppins, superfície areia e microinterações locais. `catalog-offers.js` revela a seção por IntersectionObserver com fallback e reduced-motion. Os pacotes mantêm dados, consulta e Ver mais; não há campo de imagem por pacote no modelo atual, portanto preservar as fotos reais já usadas. Textos padrão antigos de romance são atualizados na leitura apenas se coincidirem exatamente com os defaults anteriores; textos personalizados e fotos permanecem preservados.

## Redesign editorial de excursões e pescadores

`#group-experiences` contém `#grupos-excursoes` e `#pescadores` juntos após quartos, com cabeçalho central e composição alternada. Estilos novos em fishing.css são limitados ao wrapper; não alterar a página de organização de grupos. O CTA de excursões agora consulta WhatsApp com mensagem própria; o link secundário Organizar meu grupo mantém `/grupos`. Não copiar números fixos. Fotos reais preservadas; fishing continua condicionado a fotos/visible. Defaults antigos exatos de fishing são atualizados na leitura, preservando personalizações. `group-experiences.js` não usa bibliotecas e respeita reduced-motion. Teste de referência: `--fishing-only`.

## Experiência romântica personalizada

Leia `docs/experiencia-romantica.md` antes de continuar. Nova rota `/experiencias/decoracao-romantica`, API `/api/romance/[operation]`, catálogo/variantes/pedidos/fotos privadas na migração `supabase/migrations/20261029112902_romantic_experience.sql`. Reutiliza `party_guest_dispatch` nativo e a mesma transação para hospedagem e adicionais; `bookings.total` é total combinado, snapshots preservam parcelas. Sem novo gateway ou conector HQBeds; confirmação continua manual, fotos somente reais. Administração aberta na aba Reservas sem novo tópico no menu. Interface usa o mecanismo local de idiomas com espanhol adicional e fallback português no editorial antigo.

**Atualização em 29/10/2026:** o usuário autorizou explicitamente a aplicação da migração, resolvendo o bloqueio anterior. A migração foi aplicada com sucesso pelo Supabase `apply_migration`, nome `romantic_experience`. Não reaplicar. Verificados RLS nas quatro tabelas, bucket privado 3 MiB/JPG/PNG/WebP, ausência de acesso direto de anon/authenticated às tabelas e catálogo vazio. Advisors sem novos avisos; permanece a configuração preexistente de proteção contra senhas comprometidas desativada no Auth. Publicação autorizada por Git para main. Os testes `scripts/test-romance-database.py`, `scripts/test-romance-races.py` e `scripts/test-romance-flow.mjs` usam PostgreSQL isolado no Docker `lotus-romance-test`, sem dados de produção.

Solicitação adicional pendente: corrigir somente o enquadramento das fotos 10 e 16 do carrossel da home; demais fotos devem ficar idênticas. O domínio `asojfispuomhbfapqdmi.supabase.co` está bloqueado pela política de rede. Já solicitada liberação ao usuário. Não houve ajuste nas fotos nem publicação. Os arquivos url e urlSource de cada uma têm bytes idênticos; não assumir que a origem contém enquadramento diferente. Inspecionar pixels antes de alterar o recorte, preservar revisão editorial e todos os demais campos.

## Opções de adicionais autorizadas em 29/10/2026

O usuário autorizou o cadastro dos seis itens e preços de referência da imagem: espumante95, vinho75, Ferrero55, pétalas80, balões65, porta-retrato45 (reais). A migração adicional `romantic_catalog_options` insere apenas nomes ausentes, sem sobrescrever preços ou produtos existentes. Fotografias de produto agora são opcionais; quando usadas, precisam ser reais e aprovadas pelo validador existente. Cartões sem foto são textuais, nunca preenchidos por imagens genéricas. Variantes de espumante: Brut/Rosé/Moscatel; vinho: tinto seco/suave/doce, branco seco/suave/doce, Rosé. Cada variante tem preço próprio editável. Detalhes expansíveis nativos no público, acesso **Decoração e adicionais** no menu abrindo Produtos e variantes; manter os tópicos e a ordem persistida existentes. Testes novos em `scripts/test-romance-catalog-migration.py`, e cobertura atualizada da jornada completa em `scripts/test-romance-flow-browser.py`.

## Reformulação premium local — não publicar automaticamente

O pedido mais recente de redesign da experiência romântica determina explicitamente **não realizar deploy em produção automaticamente**. Essa instrução prevalece sobre a autorização antiga de push: não enviar esta reformulação para `origin/main` sem nova instrução do proprietário. Leia `docs/reformulacao-romantica-premium.md`. Hero azul/areia, progresso de quatro etapas, mensagem especial salva nas instruções existentes, dropzone privada, revisão e barra móvel; backend, banco, preços e rotas preservados. A etapa de fotos aparece com orientação de opcionalidade quando não há item personalizado. Configuração antes do login é permitida, fotos/finalização continuam exigindo Google. Testes locais completos aprovados; não declarar teste visual de fotografias reais ou homologação de provedores externos. Manter a seleção compacta por rádio e quantidade compartilhada solicitada anteriormente.

### Autorização de publicação desta reformulação

Em 29/10/2026, após a entrega local do commit `558d8e6`, o usuário respondeu explicitamente **“pode publicar”**. Isso autoriza a publicação desta reformulação pelo fluxo Git/Vercel e resolve a restrição de publicação pendente descrita acima. Não há migração a aplicar. Manter a exigência de nova autorização para futuras revisões que explicitamente proíbam deploy.

## Configurador por camadas — nova revisão local, não publicar automaticamente

O TXT mais recente pede configurador visual e explicitamente proíbe deploy automático. A autorização anterior de publicar referia-se à revisão anterior, já publicada. Não fazer push desta nova revisão para main sem nova instrução. Leia `docs/configurador-romantico-camadas.md` e `images/romantic/ASSETS.md`.

`RomanticRoomPreview` integra-se ao carrinho existente, com configuração central, camadas SVG originais, comparador, modal e galeria. Exemplos de flores/cartão ausentes do catálogo são somente visuais e não podem entrar no pedido ou no preço. Não semear produtos ou preços. Fotografias pessoais permanecem privadas no serviço existente.

Atualização: o proprietário enviou o original em ZIP. `images/romantic/user-room-reference.jpg` está incorporado, com 1920×764 e 144.931 bytes, sem recompressão. Hash/origem em `images/romantic/ASSETS.md`. O perfil `userReference` está ativo e as quatro camadas foram conferidas sobre a imagem; o esquema é apenas fallback. Manter a identificação de imagem ilustrativa, sem atribuir a foto à pousada ou uma licença externa inventada. A pesquisa Unsplash anterior não gerou nenhum asset incorporado. A dependência de rede para a base foi resolvida pelo envio do arquivo. Verificar calibração com `scripts/test-romantic-reference-layout.py` e fluxo completo com `scripts/test-romance-flow.mjs`. Esta revisão permanece sem autorização de deploy automático.

## Preferência vigente — publicação automática autorizada

Após a conclusão e os testes do configurador com a imagem original, o usuário instruiu explicitamente **“faça publicações automaticamente”**. Essa é a preferência mais recente e substitui as restrições anteriores de não publicar automaticamente registradas neste documento e nos relatórios históricos. Publicar as alterações concluídas e verificadas deste projeto por push para `origin/main`, acompanhando o check da Vercel, sem solicitar confirmação de rotina. Preservar alterações remotas e não usar force-push. Uma instrução futura explícita que proíba uma publicação específica prevalece para aquela revisão. Essa preferência não autoriza exclusões destrutivas de dados ou ações fora do escopo solicitado. O configurador por camadas e a incorporação da imagem original estão autorizados para publicação agora; não há migração pendente nessa revisão.

## Restauração seletiva da experiência romântica

A instrução mais recente remove o configurador artificial por camadas e **proíbe deploy automático desta revisão**. A referência é `558d8e6` (antes de `038d817`). Preservar quatro etapas, catálogo, rádios/quantidade, cotação, fotos privadas, revisão e envio. O painel “Sua surpresa está ganhando vida” mostra somente produtos selecionados e suas fotografias reais do catálogo; sem foto cadastrada, mostrar aviso textual, nunca inventar imagens. Não reintroduzir comparador, coordenadas, demos ou sobreposições. Backend e banco não foram modificados.

O proprietário autorizou explicitamente publicar esta restauração seletiva com a instrução “publique”. Enviar a revisão já validada pelo fluxo Git/Vercel, preservando main; nenhuma migração necessária.

## Refinamento posterior do catálogo romântico

O novo documento pede refinamento premium, priorizando catálogo e resumo visual, e **não autoriza deploy automático**. Leia `docs/refinamento-catalogo-romantico.md`. A autorização “publique” anterior valeu para a restauração já publicada. Preservar galeria de produtos individuais sem simulação de quarto, seleção compacta, fotos privadas e APIs. Cadastro sem foto usa aviso textual; não inventar imagens.

## Publicação automática reafirmada

Após o refinamento do catálogo, o proprietário autorizou publicar esta revisão e fazer push direto ao terminar as próximas alterações verificadas, sem perguntar novamente. Esta autorização substitui as restrições anteriores de deploy registradas neste arquivo e nos documentos da experiência romântica. Preservar commits remotos, não fazer force-push e conferir o resultado da Vercel.

## Decoração personalizada em Minha conta

`conta.js` abre um diálogo privado ao clicar em **Ver decoração personalizada**. Consulta `/api/romance/mine`, seleciona o pedido pelo `booking_id` da reserva e mostra snapshots dos itens/variantes/quantidades/preços, instruções, total e estado operacional. Fotografias vêm de `/api/romance/file?id=...` com URLs temporárias; limpar conteúdo e abortar requisições ao fechar ou trocar de conta. Sem cache local, sem novo endpoint ou migração, sem consulta ao catálogo atual para reconstruir um pedido antigo. A lista indica o que foi solicitado, não preparação concluída. Teste integrado em `scripts/test-romance-flow-browser.py`: abertura, snapshots, fotos privadas, escape/retorno de foco, mobile/desktop e erro/retry.

## Orientação de pendências antes do envio romântico

O botão **Enviar minha solicitação especial** deve continuar clicável quando faltarem informações: validar antes de qualquer criação de reserva, selecionar a etapa correspondente na timeline, mostrar orientação junto ao campo e mover foco/rolagem até ele. `missingRequirement`/`guideRequirement` em `romance-experience.js` cobrem hospedagem, catálogo/itens, quantidades, Google, fotos obrigatórias/excedentes, nome, telefone e consentimento. Desabilitar somente durante envio/upload ou após conclusão; nunca enviar dados incompletos. Revalidar preços/disponibilidade pelo fluxo existente. Testes locais cobrem foco em nome/telefone/autorização, foto ausente, fotos excedentes, quantidade inválida e quarto ausente, preservando idempotência e fotos privadas.

## Jornada romântica em quatro telas

A experiência agora exibe somente uma etapa por vez, mantendo os elementos e dados no DOM: Hospedagem → Surpresa → Fotografias (orientação de opcionalidade quando aplicável) → Revisão. Selecionar quarto não avança automaticamente; **Próxima etapa** e **Voltar** controlam o fluxo. Removido o IntersectionObserver que alterava a etapa conforme rolagem. Preservar todas as escolhas ao navegar. Ao finalizar a revisão, `#rx-final-review` abre o resumo financeiro antes de permitir o envio real; ele substitui a coluna lateral permanente. Pendências fecham esse diálogo e levam ao campo da etapa correta. Após envio, manter o comprovante existente em outro diálogo, sem sobrepor os dois. Não fazer uma nova reserva ao simplesmente abrir o resumo.

## Cabeçalhos transparentes das abas públicas

`public-header.css`, servido por `prepare-public.mjs`, centraliza as superfícies transparentes dos cabeçalhos públicos. `legacy-page.ts` injeta o arquivo nas abas públicas, preservando o cabeçalho próprio da home e o painel administrativo. A rota romântica também carrega o arquivo: `.rx-page-header` sobrepõe o hero, com marca branca, links claros, seletor de idiomas legível e espaço reservado no texto para não sobrepor os títulos. Nas páginas sem hero fotográfico, manter texto escuro sobre o fundo da página, sem inserir imagens de capa artificiais. Não remover links, autenticação ou seletores existentes.

## Lembranças na etapa Fotografias

A categoria real `lembrancas` é renderizada uma única vez e movida para `#rx-memory-products`, dentro da etapa 3. Porta-retrato e envio da foto ficam juntos. Os dois contêineres de produtos reutilizam os mesmos eventos e o mesmo carrinho; não duplicar inputs, IDs, produtos ou preços. Permitir avançar da etapa 2 sem adicional para quem escolherá somente uma lembrança na etapa 3; continuar exigindo ao menos um adicional e a quantidade correta de fotos antes da revisão/envio. Validações de quantidade de lembranças devem direcionar à etapa 3. Demais itens permanecem em Surpresa. Upload, Google e fotos privadas preservados.

## Revisão sem histórico de experiências

Removida a seção `#rx-mine` da página romântica, assim como a consulta automática `api('mine')` usada exclusivamente nessa listagem. A revisão apresenta apenas a solicitação atual, seguida de finalizar/conferir valores. Não reintroduzir reservas antigas nesse formulário. O histórico e o diálogo privado da decoração continuam disponíveis em Minha conta, com seus endpoints preservados. Manter a recuperação do rascunho atual e o comprovante de envio.

## Download de fotos na preparação administrativa

Em `admin-romance.js`, cada anexo oferece **Abrir foto** e **Baixar foto**. O download consulta `admin_file?id=...&download=1`; a API preserva a autorização existente de acesso ao arquivo e gera URL assinada de 120 segundos com a opção oficial `download`/nome seguro. Baixar os bytes originais, sem converter imagens ou tornar o bucket público. A opção padrão de visualização continua inalterada. Teste de navegador verifica o download real, nome/extensão, igualdade dos bytes, acesso negado sem cookie administrativo e erro após exclusão autorizada da foto. Sem migração.

## Controles dos detalhes da decoração

Nos detalhes “Preparação especial do quarto”, não exibir os botões Pedidos e preparação, Produtos e variantes, Voltar aos pedidos e Registrar recebimento. Essa tela deve focar no pedido, anexos, atribuição/confirmação e situação operacional. A navegação geral permanece nas listagens/editor próprios e o catálogo continua acessível pelo menu administrativo; os recebimentos continuam na aba própria. Não remover os serviços nem registros correspondentes.

## Roda de fotos dos pescadores

O álbum de `/pescadores` agora usa dez posições em roda: nove fotos periféricas de tamanhos progressivos e uma central maior. `pescadores.js` avança a cada 2 segundos: centro → menor posição, nona → centro; animação de 800 ms preserva fotos na vertical. O CMS permite até 10 fotos; com menos, a roda repete somente as fotos cadastradas, sem criar imagens fictícias. A ampliação e a contagem usam os originais, sem contar as repetições. O álbum exibe apenas setas anterior/próxima abaixo das fotos à direita, sem legenda ou botão de pausar/reproduzir. Foco/hover/fora da tela/aba oculta/lightbox suspendem o temporizador; reduced-motion mantém a navegação manual. Verificar com `node scripts/test-fishing-page.mjs` e `python3 scripts/test-fishing-wheel-browser.py` (fixture isolada, nenhuma escrita no CMS).

O editor de fotos em `admin-showcases.js` prepara imagens acima de 3 MB no navegador (até 50 MB de entrada), mantendo o envio abaixo do limite de 3 MB. Mostra resultado junto à foto e exige Salvar no site para publicar. Teste sintético: `python scripts/test-showcase-photo-browser.py`.

Na home, o usuário pediu exibir o título **Quarto Triplo Superior** no destaque alimentado por `triplo-standard`, mantendo exatamente suas fotos e demais textos. O título é aplicado apenas na renderização da home em `legacy-page.ts`; preservar cadastro, catálogo e regras de reserva.

Instagram usa somente o container fixo em `instagram-content.ts`. No editor há três imagens independentes (`backgroundImage`, `firstImage`, `secondImage`), sem lista/adicionar/carrossel. Publicações antigas recebem as três primeiras fotos anteriores (ou da galeria usada antes como fallback), sem regravar o banco. Campos de fotos/intervalos antigos ficam ocultos para preservar o documento. Teste: `node scripts/test-site-editor.mjs --instagram-only`.

Na home, o seletor de idioma mostra bandeira, nome e seta no topo; com `.home-header.is-compact`, mostra apenas bandeira e seta, preservando o nome acessível. Inglês usa a bandeira dos EUA. Teste de rolagem nos quatro idiomas em `scripts/test-site-language-browser.py`.

Cards de praias têm anterior/próxima em `itacare-content.ts` e `itacare.js`. A prévia na home troca fotos por `discovery-photos.js`, preservando os links para o destino. Manter controles fora dos links e esconder ambos em álbuns com uma foto. Teste: `node scripts/test-site-editor.mjs --guide-only`.

As fotos de excursões e pescadores na home têm um recuo de 3 px nas bordas externas. O filtro público distingue 1–2 hóspedes (Standard/Superior), 3 (Triplo) e 4–5 (Família), por quarto e contando todas as crianças. As capacidades físicas e tarifas por ocupação do servidor permanecem autoritativas.

O seletor compartilhado `stay-party.js` permite no máximo 5 pessoas por quarto, contando todas as crianças. Os botões de adultos e crianças compartilham esse limite; múltiplos quartos continuam permitidos. Consultas antigas de seis hóspedes devem ser orientadas a corrigir a composição, sem cotar menos pessoas silenciosamente.

A home exibe somente a primeira foto de `fishing.photos`, em `fishing-content.ts`. A rota `/pescadores` mantém o álbum completo para o carrossel em roda. Não apagar nem truncar a lista no CMS.

Em `/pescadores`, somente até 600 px: roda com proporções originais (centro 44%, periferia 10% a 22%), títulos de memórias/acomodações com 28 px e setas com 32 px. Preservar as medidas existentes do desktop. Cobertura em `scripts/test-fishing-wheel-browser.py`.

No desktop (a partir de 768 px), o carrossel de pescadores continua a cada 2 s durante hover/foco; abrir a foto pausa e fechar retoma. Preservar reduced-motion, aba oculta e fora da tela, assim como o comportamento mobile. O card Família em `/pescadores` informa Até 5 pessoas por quarto.

Auditoria editorial em `docs/auditoria-editor-site.md`; verificação sintética com `node --experimental-vm-modules scripts/audit-site-editor.mjs`. Campos sem consumidor foram retirados dos formulários, preservando a estrutura legada. O freezer usa `fishing.highlight` na home e em `/pescadores`. Listas antigas de banheiro/vista do editor de quartos não devem ser reintroduzidas: usar a lista de comodidades com ícones. Pescadores acompanha Quartos na ordem da home; blocos extras após fishing acompanham o conjunto.

A legenda sobre a foto de capa de `/pescadores` fica oculta até 600 px. No desktop usa 44% da largura da foto e padding compacto. Os quatro CTAs de grupo/WhatsApp usam SVG de seta fina, preservando URLs e formulários.


## Rodapé global e entrada pública

`src/lib/public-shell.ts` aplica o rodapé único de `site-footer.ts` a todas as rotas públicas, incluindo pescadores e experiência romântica. Contatos vêm exclusivamente de branding/operations no CMS; e-mail vazio não gera contato fictício. O marcador do embed cadastrado (CID `0x5549d0040f6757ff`) foi conferido com a ficha Google Pousada Flor de Lotus, Rua Hibisco 33, Itacaré. O usuário confirmou em 03/11/2026 o telefone cadastrado 557399728505 e o mapa existente; não substituir pelo telefone diferente da ficha Google. E-mail oficial informado pelo usuário: flordelotuspousada1@gmail.com, publicado em operations.contactEmail na revisão 68, preservando a revisão anterior no histórico. Layout em `site-footer.css`, mapa oficial lazy de 210 px; endereço e link de rota removidos da exibição normal por pedido do usuário (link só no fallback de erro). Logo e frase menor centralizadas verticalmente, sem CTA na faixa institucional. Títulos de 13 px alinhados; conteúdos de contato/social centralizados em áreas de 210 px, alinhadas ao mapa no desktop. Teste integrado: `node scripts/test-site-editor.mjs --public-shell-only` (contatos sintéticos apenas na fixture).

`site-intro.js/css` mostram a abertura em entradas diretas/externas, inclusive hashes e outras rotas públicas. Links internos passam normalmente; um registro temporário de caminho/horário, sem dados de hóspedes, cobre links internos sem referrer e novas abas. Respeitar reduced-motion. Não voltar ao bloqueio de intro por sessão.

Em `/pescadores`: etapas → acomodações → avaliações. Os cards surgem uma vez em sequência de 180 ms; até três avaliações reais publicadas alternam a cada 3 s apenas com seção visível, com controles e reduced-motion. Nome/source acima da citação, abaixo do título. Teste: `python scripts/test-fishing-reviews-browser.py`.


## Cobertura completa de espanhol

O seletor já aceitava `es`, mas 752 frases do dicionário ainda tinham somente inglês/hebraico. `site-translations.json` agora exige três traduções por frase, na ordem EN/HE/ES; `site-language.js` valida essa estrutura e usa a versão 13 da URL do dicionário para renovar o cache. Não adicionar frases com espanhol ausente. O teste `python scripts/test-site-language-browser.py` verifica textos reais (não apenas lang/bandeira), preferência entre rotas, conteúdo dinâmico, menu mobile, restauração do português e preservação dos dados dos formulários. Novos textos editoriais desconhecidos continuam em português até receber tradução local; não enviar conteúdo nem dados de hóspedes a tradutores externos.

A cobertura também inclui a cópia editorial publicada em pescadores ("As boas mentiras começam" e freezer), Instagram e títulos de praias/cachoeiras. Os atributos de interface de textarea são traduzidos, mas seu texto/valor digitado continuam excluídos. `--public-shell-only` reproduz a cópia publicada e verifica essas seções em desktop/mobile, restauração do português e mensagem intacta.


## Hospedagem romântica sem seletor de categoria

O usuário removeu o campo “Categoria do quarto / Todas as categorias” da experiência romântica. Não reintroduzir `#rx-category`: a consulta lista as acomodações compatíveis com as datas, hóspedes e preferência de andar. Preservar `categoryFits`, capacidade, cotação e seleção da hospedagem; categorias do catálogo e dos adicionais continuam intactas. Verificação integrada de busca/seleção sem esse campo em `--public-shell-only`, com disponibilidade sintética e sem reservas reais.


## Reservas acessíveis e detalhes pelo aviso

`admin.js` usa tabela compacta no desktop e cartões até 1100 px; manter as ações dentro da tela, sem exigir rolagem horizontal. **Ver reserva** abre `#booking-details-dialog` com os dados administrativos já autorizados e ações compartilhadas com a lista. Avisos disparam `lotus:admin-booking-open` com o ID exato e carregam esse diálogo. Atribuição retorna aos detalhes; pendentes sem unidade mostram a orientação para Definir quarto antes de confirmar. Preservar as APIs e regras de status/estoque/cotação existentes, confirmação de cancelamento, pausas de atualização durante interação e limpeza do diálogo no logout. Nenhum dado pessoal é gravado em storage. Testes sintéticos: `python scripts/test-booking-panels-browser.py` e `python scripts/test-bulk-bookings-browser.py`; cobrem aviso, atribuição, confirmação/cancelamento, erro de concorrência, foco e ações visíveis em 320–1600 px.


## Seleção e cancelamento em lote

A barra de reservas inclui Confirmar, Cancelar, Excluir e Limpar seleção. Cancelar é atômico no RPC existente, passa pelo fluxo normal de status e preserva o histórico e os valores, inclusive cancelamento da decoração/liberação de estoque por triggers. Não confundir cancelamento com exclusão. Selecionar todas considera somente as reservas exibidas; filtros editoriais não devem selecionar reservas ocultas. A seleção explica quantas aguardam quarto e oferece Definir quartos pendentes, abrindo o primeiro detalhe sem atribuição automática. Limpar seleção atualiza checkboxes/contagem imediatamente. Ações individuais e em lote se bloqueiam enquanto a outra operação está em andamento. Testes: navegador de bulk, adaptador `scripts/test-supabase-next.mjs`, PostgreSQL local `scripts/test-bulk-bookings-database.py` (container `lotus-bulk-qa`, fixtures com rollback). A migração `bulk_booking_cancellation` apenas estende a função; não altera reservas existentes.


## Pendentes visíveis no calendário

Reservas `pendente` mantêm amarelo mesmo quando as datas já passaram; o detalhe informa quando o período terminou sem aprovação. Unidades provisórias continuam tracejadas, sem atribuição automática. A faixa de pendências mostra total e quantidade no período/filtros e permite navegar ao mês de uma pendente fora do período; “Ver todas as pendentes” limpa filtros explicitamente. Nunca desenhar uma reserva em datas diferentes das reais para fazê-la aparecer. Teste sintético em `scripts/test-admin-calendar-browser.py`, incluindo pendente antiga, ausência no mês selecionado, filtros e salto para o mês correto.

## Definição de quarto por ocupação do pedido

No administrativo, `assignmentCategory` em `admin.js` e `lotus_private.assignment_category` no banco usam o total de hóspedes, incluindo crianças isentas: 1–2 → Standard/Superior (unidades comuns com capacidade até 3); 3 → Triplo Standard/Superior (capacidade 3); 4–5 → Família/Família Superior (capacidade suficiente). Uma unidade física de três lugares atende também pedidos duplos; não exigir capacidade física exatamente 2. A lista identifica categoria, número e ocupação do pedido e exclui unidades inativas/ocupadas. Sem opções, salvar fica desabilitado. Pedidos antigos acima de 5 exigem revisão, sem reduzir hóspedes silenciosamente.

A seleção explícita do proprietário permite ambos os andares e atualiza `room_floor` e a categoria correspondente na atribuição; substitui a restrição anterior ao andar/categoria solicitados para essa ação administrativa. Reservas físicas antigas/de grupos preservam categoria nula. Preservar valor cotado, datas, hóspedes e status: definir unidade não confirma automaticamente. Não alterar `category_matches`, disponibilidade/cotação pública ou reservas existentes na migração. Testes sintéticos: `scripts/test-assignment-browser.py`, `scripts/test-assignment-database.py`, `database/test-occupancy-aware-assignment.sql`.

## Detalhes e ações diretas no calendário

Clicar no bloco da reserva chama `details:openBookingDetails` com o ID exato, abrindo diretamente a ficha compartilhada. Não mostrar o resumo intermediário nem encaminhar à listagem geral. A ficha oferece Confirmar para pendentes com unidade, Cancelar e Definir quarto quando necessário; manter a atribuição obrigatória antes de confirmar. Pendentes antigas conservam a orientação de período encerrado. Preservar período/filtros/rolagem, retornar foco ao bloco ao fechar e pausar polling durante o diálogo. `scripts/test-admin-calendar-browser.py` cobre desktop/mobile, ID exato, atribuição, confirmação/cancelamento isolados, crianças, valores e contato. Sem nova API ou migração.

Nos botões compartilhados da reserva e no título do diálogo de atribuição, usar **Definir quarto** somente quando `room_assigned===false`; após atribuir, usar **Alterar quarto**, inclusive em pendentes ainda não confirmadas. A troca de rótulo não muda a lógica de atribuição/confirmação.

## Confirmação visual de cancelamento individual

`confirmBookingCancellation` em `admin.js` substitui `window.confirm` para cancelar uma reserva/bloqueio individual. Usar diálogo centralizado com ID/nome, aviso de liberação das datas/histórico, Voltar e confirmação explícita. Escape/fechar/Voltar não enviam requisição; manter foco seguro em Voltar, bloquear ações concorrentes/polling enquanto aguarda resposta e limpar no logout. Estilo responsivo compartilhado em `site-dialog.css`. Testes de painéis/calendário usam o diálogo real com fixtures sintéticas; incluem centralização em desktop/mobile.


## Diálogos compartilhados no site e painel

`site-dialog.js/css` fornece `window.lotusDialog.confirm(message,options)` e `.alert`, ambos assíncronos. Todos os avisos/confirm nativos em código próprio foram substituídos: ações individuais/em lote, excursões, decoração/fotos, anulação financeira, temporadas, remoção editorial, descarte de políticas e validações públicas. Não sobrescrever `window.confirm/alert`: aguardar explicitamente cada confirmação antes da mutação. Texto entra por `textContent`, nunca HTML. Foco inicial em Voltar nas confirmações, Escape/fechar retornam false, fila de diálogos, fechamento no logout e polling administrativo pausado durante a decisão. Manter o `beforeunload` nativo de alterações editoriais não salvas: esse aviso é controlado pelo navegador e não pode ser customizado. Recursos carregados antes dos consumidores em admin/index/grupos/reservas e copiados pelo prepare-public. Teste isolado `scripts/test-site-dialog-browser.py`, além de bulk/painéis/calendário/grupos/editor. Traduções públicas locais atualizadas com cache v14. Sem migração de dados.

## Tarifas por acomodação e tabela de períodos

`admin-rates.js` organiza **Diárias padrão** e **Valores por período** por Standard/Superior e Single (1), Duplo (2), Triplo (3), Família (4), Família (5). O usuário confirmou em 07/12/2026 que Família deve ter valores diferentes para 4 e 5 pessoas. Não reintroduzir 6 pessoas na interface, nem apagar tarifas históricas de 6. Edição em uma tela para até dez valores, salvamento atômico, campos vazios novos usam a base, existentes são obrigatórios para não apagar preços sem querer. Exemplos existentes permanecem marcados e não reserváveis.

As datas do editor são **primeira e última noite incluídas**. Converter a última para +1 dia apenas no envio ao intervalo `[start,end)` do banco; a apresentação converte de volta. Manter ano completo e períodos que atravessam meses/anos. Cada intervalo agrupa preços existentes, pode ser editado/excluído em conjunto sem alterar reservas. O banco rejeita sobreposição para a mesma combinação andar/ocupação e revisões antigas; erro preserva o formulário.

`database/seasonal-rate-matrix.sql` estende `public.lotus_rate_api` para payload `{entries:[...]}` em save/delete, com helper privado `rate_matrix_dispatch`: admin/sessão válidos, 1–10 itens únicos, validação de período comum, lock e reaproveitamento de `rate_dispatch` em uma transação. **O fallback do wrapper deve continuar em `party_rate_dispatch`**, preservando catálogo, disponibilidade, preços por pagantes e crianças isentas. Não trocar por `rate_dispatch` diretamente. O endpoint `/api/rates` é o existente. A migração só instala funções, sem cadastrar preços ou alterar dados do proprietário. Polling pausa durante a edição para preservar campos.

Verificação sintética: `scripts/test-rate-matrix-browser.py`, `scripts/test-rate-matrix-database.py`, `database/test-seasonal-rate-matrix.sql` e teste de categorias atualizado. Inclui tarifas por noite cruzando períodos, fallback, rollback integral em conflito/revisão antiga, datas inclusivas no editor, Família 4/5 independente e responsividade.

No editor de temporadas, `last.min` acompanha a primeira noite ao abrir e em input/change. Se a primeira for movida para depois da última já escolhida, limpar a última e orientar a seleção. Entrada manual anterior continua inválida pelo min e pela validação do envio; mesma data é permitida por representar uma única noite. Cobertura em `test-rate-matrix-browser.py` inclui dezembro/2026 → janeiro/2027 e edição de período existente.

## Ativar/desativar preço de temporada por acomodação

`occupancy_rates.active` inicia true para preservar os preços existentes. Somente temporadas podem ser desativadas; diárias padrão permanecem ativas. Cada célula com preço em Valores por período tem Ativar/Desativar, status acessível e, quando desativada, mostra a diária padrão em aplicação. A ação preserva valor/datas e usa revisão para rejeitar concorrência. Editar um preço desativado não o reativa; novas temporadas começam ativas. Não remover a constraint de sobreposição: períodos salvos continuam exclusivos por andar/ocupação.

`database/seasonal-rate-activation.sql` filtra ativos em `occupancy_quote` e no mínimo de preço do catálogo. O toggle privado exige admin/sessão, aceita apenas boolean real e incrementa revision. O wrapper público mantém batch via `rate_matrix_dispatch` e consultas públicas via `party_rate_dispatch`. O endpoint POST `/api/rates` recebe `{id,revision,active}` para alternar, sem recotar reservas existentes. RLS/permissões da tabela mantidos. Testes: `scripts/test-rate-activation-database.py` e navegador de matrix atualizado, incluindo retorno à base, reativação, isolamento entre andares/ocupações, revisão antiga, edição de preço inativo e valor histórico de reserva.

## Controles diretos de pacotes

Os cartões em Pacotes oferecem Editar, Ativar/Desativar e Excluir. A alternância altera somente `active`, preservando nomes/preços/datas e reservas. Excluir pede confirmação pelo diálogo compartilhado e só remove pacotes sem nenhuma reserva vinculada; inclusive vínculos de reservas canceladas impedem exclusão para preservar o histórico. Orientar desativação nesses casos. Não apagar nem desvincular reservas para excluir um pacote.

API: POST `/api/packages/:id/status` e DELETE `/api/packages/:id`, com `{expected_active,...}`; o servidor fixa o ID pela URL e exige sessão. `lotus_package_management_api` invoker chama helper privado com is_admin/sessão, lock de linha, comparação do estado anterior e proteção por FK. A migração apenas instala funções, sem mudar pacotes reais. `packageBusy` pausa polling/ações concorrentes. Testes sintéticos: `scripts/test-package-management-browser.py`, `scripts/test-package-management-database.py` e adaptador Next (ID forjado, autenticação, CSRF, status/delete). Sem remoção de histórico.

## Desativação direta de quartos para manutenção

Cada cartão de Quartos tem Desativar/Ativar quarto. Reutilizar PUT `/api/rooms/:id` e o editor autorizado existente, preservando nome/tipo/capacidade/preço/andar/família e link editorial. Sem nova tabela/migração. Desativar exige confirmação e informa a quantidade de reservas atuais/futuras pendentes ou confirmadas; não criar reserva/bloqueio fictício, não cancelar estadias existentes. Inativo sai do estoque público/atribuição e continua administrável; o calendário mantém suas reservas. Reativar libera somente as datas livres, preservando a proteção de sobreposição. `roomBusy` pausa polling e ações durante a operação.

Testes sintéticos: `scripts/test-room-activation-browser.py` e `scripts/test-room-activation-database.py` verificam confirmação/Escape, preservação dos campos/valores/histórico, rejeição de novas reservas/atribuições no servidor, reativação e mobile. Cabeçalho administrativo permite quebra de linha até 500px para manter Cadastrar quarto dentro da tela.

## Aba única de Quartos

A navegação reúne Quartos e Conteúdo dos quartos em **Quartos**, com o título Acomodações, do seu jeito. A mesma página apresenta Fotos e descrições (cartões/editor anteriores) e Unidades e disponibilidade (estoque físico, cadastro, edição, manutenção), com atalhos de rolagem no topo. As unidades usam a foto editorial associada em vez do fundo genérico quando há foto cadastrada. Não fundir os registros: categorias editoriais e unidades físicas continuam nos serviços próprios, preservando reservas, imagens e preços. Diárias e temporadas permanece como aba própria.

`admin-showcases.js` renderiza no contêiner interno e avisa `onSaved:load` após salvar, atualizando conteúdo e unidades juntos; respostas atrasadas não substituem outra aba/contêiner desconectado. Preservar altura do conteúdo durante recarga para não deslocar as unidades. Polling periódico pausa em Quartos para não reconstruir a página durante leitura. O atalho em Editar site abre a aba única.

`admin-menu.js` oculta a chave legada showcases, assim como experiences, mas continua enviando ambas na ordem persistida para manter o contrato da API. Não apagar/resemear preferências remotas. O render mantém alias legado showcases→rooms. Testes de menu, categorias, foto grande e manutenção foram atualizados para a entrada única, incluindo edição do conteúdo refletida na unidade, atalhos e mobile. Sem migração de banco.

Os cartões editoriais usam `.showcase-admin-card` em coluna flexível; o corpo ocupa o espaço restante e Editar conteúdo usa margin-top:auto. Preservar o recuo interno inferior de 22px e alinhar os botões por linha, mesmo com descrições/comodidades de comprimentos diferentes. Não aplicar essa regra a cartões de unidades/pacotes.

## Preços corretos nos cartões públicos

`reservas.js` não deve usar o preço de 1 pessoa em todas as categorias. Antes de consultar: Standard/Superior → base de 1 pessoa; Triplo → 3; Família → 4, com indicação explícita Por quarto/noite e ocupação. Usar `starting_rates` pelo andar/ocupação corretos, sem fallback para `rooms.price` (mínimo genérico/diária legada não representa a categoria).

Após consultar datas/party, cartões e detalhes exibem **Total da estadia** usando `offer.total` autoritativo, com noites e número de quartos. Não exibir `offer.starting_price` nessa posição: ele é uma referência da base e pode divergir da temporada ativa, composição ou duração. Se o servidor não cotar um total válido, mostrar sob consulta; não substituir pelo preço padrão. Manter `expected_total` enviado igual ao valor exibido, sem recalcular preços no navegador. Dados/valores do proprietário e reservas existentes permanecem intactos.

Teste `scripts/test-catalog-prices-browser.py` usa as tarifas da captura do usuário, compara seis cartões, temporada ativa versus retorno à base, Família 4/5, payload da reserva e mobile. Categorias/filtros atualizados; mensagens públicas traduzidas localmente com dicionário v15.

## Aviso imediato ao confirmar seleção sem quarto

Em `admin-bulk-bookings.js`, Confirmar selecionadas fica clicável para orientar quando houver pendente selecionada com `room_assigned===false`. Clique/Enter abre o diálogo compartilhado com “Selecione o quarto para confirmação da reserva”. Não depender de title/hover, não enviar HTTP nem confirmar parcialmente a seleção nesses casos. Manter checkboxes e oferecer o atalho existente Definir quartos pendentes. Sem seleção, durante ação concorrente ou excedendo o limite quando já há quartos definidos, as proteções continuam. Confirmar normalmente só depois de atribuir as unidades ou retirar pendentes sem quarto da seleção. Teste bulk inclui seleção mista, seis sem unidade e uma por teclado; mantém cancelamento/limpeza/exclusão.

## Avaliações públicas sem pesquisa e com cartões uniformes

Removidos campo/label de busca de `avaliacoes.html`, listener e filtro textual em `reviews.js` e atributo redundante data-review-search dos cartões. Manter filtros por plataforma, contagem, Ver mais avaliações, links de origem e estados vazios; não remover avaliações nem campos do CMS. Na página dedicada, `.rv-grid` usa linhas flexíveis iguais (`grid-auto-rows:1fr`) e stretch; cards em coluna flex com corpo expansível e footer na base. Não cortar comentários nem impor altura fixa em pixels; Ler avaliação completa continua funcionando. Não alterar a prévia da home por esta regra escopada a `.reviews-page`.

Verificação isolada: `node scripts/test-site-editor.mjs --reviews-only`, cobrindo ausência de busca, 17 avaliações/carregamento incremental, filtros/publicação/preservação de texto e mesma altura/espaçamento de rodapé em 1440/900/390/320px, inclusive comentário expandido.

Na seção de notas de /avaliacoes, o usuário removeu o texto Conheça as notas registradas..., o aviso Resumo cadastrado pela pousada... e o fallback Data de atualização não informada. Não reintroduzir esses textos no HTML/renderizador. Mostrar data da plataforma somente quando houver data real cadastrada; preservar notas, escalas, links e campos administrativos legítimos.

## Idiomas: experiência romântica, conta e layouts RTL

O dicionário/asset de idioma usa versão 16. `site-language.js` normaliza NFC e caracteres invisíveis somente na busca das frases, preservando o texto original para restauração; carregar o dicionário local com no-store. Scripts públicos usam `/site-language.js?v=16`, e a detecção em `legacy-page.ts` aceita querystring para evitar scripts duplicados. Completar cópia romântica/avisos locais sem alterar o conteúdo publicado no CMS.

Traduções EN dos quartos Superior usam Upper Floor (andar superior). Incluir os destaques publicados Para conservar bebidas e alimentos., Espaço para seus pertences. e Entretenimento para seu descanso. Não modificar rótulos/categorias ou fotos no banco para traduzir.

Minha conta agora carrega o tradutor local e segue a preferência escolhida no site em EN/ES/HE. Traduzir somente a interface: preservar nomes, e-mails, telefone e mensagens pessoais (translate=no/bdi), nunca enviar dados a tradutor externo ou armazenar reservas em storage. Valores monetários permanecem em reais e inalterados. Mensagem vazia de decoração pode ser traduzida; instruções reais do hóspede não. Autenticação e cache privado das APIs permanecem intactos.

A viewport da galeria da home tem direction:ltr, pois os cálculos de translateX usam coordenadas LTR; o restante da página mantém RTL. Telefone e e-mail do rodapé usam bdi LTR para manter o número oficial +55 (73) 9972-8505 em ordem, sem alterar href ou dados cadastrais. CSS de contato aceita span/bdi.

Testes isolados: `node scripts/test-site-editor.mjs --language-regressions-only` (experiência romântica, título editorial NFD, galeria, interface/atualização de conta em três idiomas, dados pessoais intocados, ícones publicados e carrossel/telefone RTL em desktop/mobile); `python scripts/test-site-language-browser.py` verifica a tradução geral/restauração de português e valores de formulários. Fixtures somente, nenhuma reserva real modificada.

## Consulta pública de tarifas

`public.lotus_rate_api` usa PL/pgSQL com `SECURITY INVOKER` e IF/ELSIF. Não trocar por SQL CASE: o PostgreSQL verifica EXECUTE das funções administrativas de todos os ramos, bloqueando anon no catálogo e na disponibilidade. A correção está em `database/public-rate-dispatch-permissions.sql` e na migração `20261207183922_public_rate_dispatch_permissions.sql`, aplicada em produção. Não ampliar grants nem usar SECURITY DEFINER no wrapper. `scripts/test-rate-activation-database.py` agora verifica os papéis reais anon/authenticated, além dos testes de administrador e temporadas.

## Pedidos de grupos no painel

A lista de reservas e a visão geral agrupam os registros com o mesmo `excursion_id` em um pedido, com total e hóspedes somados. O contador de pendências conta pedidos. `state.bookings` continua com todas as unidades físicas para calendário e disponibilidade. `admin-excursions.js` abre os detalhes e a relação de hóspedes no modal e confirma/cancela o grupo pelo endpoint transacional já existente `/api/admin-excursions/:id/confirm|cancel`. Não substituir essa ação por chamadas individuais. A seleção de uma linha agrupada abrange todos os IDs dos quartos. Teste sintético com 19 quartos: `scripts/test-admin-grouped-bookings-browser.py`.

## Funcionários e histórico de alterações

O administrador agora cadastra **nome da pessoa, usuário e senha** em **Funcionários e acessos**. O funcionário entra em `/admin` com esse usuário e senha, sem confirmação por e-mail. Contas antigas por e-mail e o primeiro acesso legado continuam compatíveis. Não criar contas/senhas reais sem dados fornecidos pelo proprietário. `employee_access` autoriza o e-mail confirmado, verifica o UUID e uma sessão Auth viva. Desativar o acesso revoga as próximas operações imediatamente. `is_admin()` continua EXCLUSIVO do proprietário; `panel_role()` / `is_operator()` autorizam somente as operações permitidas. Não usar user_metadata, nomes ou roles enviados pelo cliente para autorizar nada.

Perfil `employee`: visão geral, reservas, atribuição de quartos, calendário/bloqueios, edição de diárias/temporadas e pacotes. Não pode editar inventário, CMS, políticas, decorações, grupos/excursões, relatórios/recebimentos, acessos ou histórico. Exclusão definitiva de reservas e pacotes permanece exclusiva do administrador. A restrição existe em `supabase-api.ts` E nas funções privadas de Postgres; ocultar menu não é autorização.

`admin-access.js` oferece cadastro/ativação de funcionários e histórico com badge de novidades. Triggers em tabelas de negócio registram ator da sessão verificada, horário, referência e campos alterados. Valores anteriores/novos aparecem para preços/status e campos operacionais; conteúdo/fotos/instruções ficam apenas como “alterado”, sem replicar arquivos privados nem senhas. Histórico imutável pelos perfis do painel e exclusivo do administrador; começa na ativação, sem reconstrução fictícia do passado.

Migrações aplicadas: `20261208185145_employee_access_and_audit.sql` e `20261208185301_employee_access_explicit_rls.sql`. Bootstrap correspondente em `database/employee-access-and-audit.sql`. Testes: `scripts/test-employee-access-database.py` (Postgres/roles reais e regressões), `scripts/test-employee-access-browser.py` (menus, onboarding, histórico e celular) e `scripts/test-supabase-next.mjs` (bloqueio HTTP por perfil). Não ampliar is_admin nem conceder edição genérica ao perfil funcionário.

### Credenciais criadas pelo gerente

Migração aplicada: `20261208190517_employee_usernames_and_credentials.sql`. O gerente define usuário único e senha (mínimo 12 caracteres), confirma a senha e pode redefini-la no painel. Não alterar o acesso existente do proprietário. Login `admin` continua sendo o alias do proprietário; nomes reservados não podem virar funcionários. Nomes de login comuns são normalizados para endereços Auth internos, sem exibir esse detalhe nos formulários. A pessoa real fica vinculada pelo nome no cadastro e histórico.

A Edge Function `manage-employee-credentials` está ativa no projeto selecionado. Código em `supabase/functions/manage-employee-credentials/`. Ela verifica o JWT pelo Auth E o papel `admin`/sessão viva por RPC antes de usar as chaves de servidor já fornecidas pelo ambiente Edge. `verify_jwt=false` é intencional para suportar as novas chaves, com autenticação explícita e obrigatória no handler. Não remover essas duas verificações, não levar a chave privilegiada para o frontend/Vercel e não colocar senhas no SQL, nas respostas ou nos logs. O banco armazena apenas usuário, UUID Auth e horário da redefinição; os hashes continuam no Auth. Redefinição só aceita um funcionário cadastrado, nunca um UUID arbitrário de administrador. Ao concluir, remove as sessões antigas e registra a mudança; criação com falha de vínculo compensa apenas a identidade criada pela mesma solicitação.

Testes adicionais: `scripts/test-employee-credentials-edge.mjs` e `database/test-employee-usernames.sql` (incluído em `scripts/test-employee-access-database.py`).

# INFRAZIA — site institucional

Site institucional estático em português, responsivo e publicado pela integração GitHub + Vercel. Identidade visual em grafite, com detalhes em azul e ciano.

## Estrutura
- `index.html`: conteúdo e estrutura da página inicial
- `grafana-infraestrutura-kit.html`: página de apresentação do primeiro produto
- `styles.css`: identidade visual, layout responsivo e estilos da página de produto
- `script.js`: menu mobile e links de contato
- `favicon.svg`: ícone alinhado à identidade visual
- `robots.txt` e `sitemap.xml`: orientação de rastreamento e indexação
- `vercel.json`: configurações básicas de segurança e URLs

## SEO e indexação

O site inclui metadados para compartilhamento, dados estruturados da organização, URL canônica e sitemap XML. Após publicar, cadastre o domínio no Google Search Console para acompanhar a indexação.

## Publicação na Vercel

O projeto já está conectado ao GitHub e à Vercel. Cada commit na branch `main` dispara uma nova publicação automaticamente.

## Publicação manual (somente se necessário)
1. Extraia o ZIP.
2. Crie uma conta gratuita em https://vercel.com/.
3. No painel da Vercel, escolha **Add New → Project**.
4. Importe o projeto por um repositório GitHub ou use a opção de deploy disponível na sua conta.
5. Como é um site estático, não precisa configurar framework nem comando de build.
6. A pasta raiz do projeto é a própria pasta que contém `index.html`.
7. Clique em **Deploy**. A Vercel fornecerá um endereço `*.vercel.app`.

## Contato
O WhatsApp está configurado para o número informado: +55 14 99635-6322.
Se o número mudar, atualize os links `wa.me/5514996356322` em `index.html` e `script.js`.

## Antes de divulgar
- Teste todos os links e a exibição em celular.
- Confirme que o WhatsApp está correto.
- Adicione política de privacidade e aviso de cookies caso passe a usar analytics, pixels, formulários ou ferramentas de rastreamento.
- Os produtos estão identificados como “em preparação”; não há checkout, pagamento ou área de cliente implementados nesta primeira versão.
- O formulário de suporte registra solicitações no Supabase por endpoint server-side e permite continuidade pelo WhatsApp.
- A marca e o domínio ainda precisam de verificação/registro próprios. A publicação do site não reserva a marca nem o domínio.


## Central de suporte remoto

A página `/suporte` apresenta os serviços de suporte remoto INFRAZIA e um formulário que prepara uma mensagem no WhatsApp. O formulário não grava dados no site nem cria chamados em banco de dados.

### Serviços apresentados
- Windows, instalação de programas e drivers.
- Impressoras e scanners.
- Equipamentos e ambientes UniFi.
- Linux, Zabbix e Grafana.

### Janela de atendimento
Atendimento agendado de segunda a sexta-feira, a partir das 17h30, sujeito à confirmação de disponibilidade. Não são oferecidos serviços para celulares, reparo físico ou roteadores genéricos.

### Privacidade e segurança
Os dados digitados são enviados somente para a mensagem do WhatsApp após ação explícita do visitante. Não solicite nem envie senhas, tokens, códigos de autenticação ou dados bancários. O acesso remoto deve ser autorizado pelo cliente. Valores e escopo são confirmados antes do início.


### Chamados de suporte e painel administrativo

A central de suporte agora registra solicitações na tabela `public.support_requests` por meio de `/api/support-request`. O cliente recebe um protocolo e pode continuar a conversa pelo WhatsApp. No painel `/admin`, administradores podem consultar chamados, filtrar por status, registrar orçamento e manter notas internas.

Antes de ativar esta função em produção, aplique a migração `supabase/migrations/008_support_requests.sql` no SQL Editor do projeto Supabase. O endpoint usa as variáveis de servidor já adotadas pelo projeto (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`); a chave privilegiada nunca deve ser publicada no navegador. A tabela não permite inserção anônima direta: novos registros são criados pelo endpoint server-side e leitura/edição ficam restritas a perfis com `role = 'admin'`.

O formulário coleta nome, telefone, categoria, descrição e preferência de agenda para responder ao chamado. Atualize a política de privacidade antes da divulgação pública e defina um prazo de retenção/exclusão dos chamados.

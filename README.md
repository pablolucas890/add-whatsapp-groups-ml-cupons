# Cupons no Mercado Livre

Extensão local para adicionar à sua conta os cupons que você recebe pelo WhatsApp. Use o perfil do navegador em que você já está conectado ao Mercado Livre.

## Instalar no Chrome

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `extension` deste projeto.
4. Abra **Extensões** na barra do Chrome e clique em **Cupons no Mercado Livre** para abrir o painel lateral.

Se a extensão já estiver instalada, clique em **Recarregar** no cartão dela em `chrome://extensions` para aplicar a atualização.

## Instalar temporariamente no Firefox

1. No Firefox 128 ou posterior, abra `about:debugging#/runtime/this-firefox`.
2. Clique em **Carregar extensão temporária** e selecione `extension-firefox/manifest.json`.
3. Clique em **Cupons no Mercado Livre** no menu de extensões para abrir a barra lateral. Se o Firefox pedir acesso ao Mercado Livre, permita o acesso para usar o formulário.

O Firefox descarrega a extensão temporária ao reiniciar. Para voltar a usá-la, carregue o mesmo arquivo. [Instalação temporária no Firefox](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

## Usar o painel

- Cole uma linha de oferta, como `🎟️ 10% OFF acima de R$199: EXEMPLO10`, ou uma mensagem com `Use o cupom: EXEMPLO10`. Confira o código extraído e clique em **Adicionar cupom**.
- Se houver vários códigos, escolha **Adicionar** em uma linha ou o botão com a quantidade de cupons, como **Adicionar 11 cupons**. O envio em lote segue a ordem do WhatsApp, uma vez por código distinto.
- Para digitar ou colar um código avulso, clique em **Adicionar cupom** quando terminar.
- Quando o painel pedir login, abra o Mercado Livre e entre na sua conta. Se o site não confirmar o envio em cerca de 3 segundos, o painel libera o próximo cupom. Consulte **Meus cupons** antes de reenviar um código sem confirmação.

O painel entrega somente o código ao formulário oficial. O navegador mantém a sessão existente. Não há servidor local, configuração de tokens ou histórico das mensagens. A extensão usa a guia de cupons já aberta na janela. Se precisar abrir uma guia auxiliar, ela fecha essa guia ao terminar, salvo se você estiver usando a guia naquele momento.

## Verificar

Execute `node --test test/coupons.test.mjs` para conferir o reconhecimento dos códigos, incluindo a mensagem com 11 cupons distintos. Com Chromium instalado, `node --test test/browser.test.mjs` testa a extensão em um perfil descartável com um formulário simulado.

Use `CUPONS_TEST_VARIANT=firefox node --test test/browser.test.mjs` para testar o código da versão Firefox no Chromium. O teste adapta o manifesto em uma pasta temporária e abre o painel como uma página de extensão. A barra lateral nativa e a instalação no Firefox são verificadas no próprio Firefox.

A integração usa o controle **Inserir código** da página e o botão **Inserir** do formulário de cupons. O método, o caminho e os campos da requisição autenticada dependem de uma verificação na sua sessão do Chrome. O próprio Mercado Livre envia o formulário. [Fluxo oficial](https://www.mercadolivre.com.br/blog/mercado-livre-como-encontrar-cupons-descontos-e-ofertas)

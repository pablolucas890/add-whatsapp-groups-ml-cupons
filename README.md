# Cupons no Mercado Livre

Extensão local para adicionar à sua conta os cupons que você recebe pelo WhatsApp. Use o mesmo perfil do Chrome em que você já está conectado ao Mercado Livre.

## Instalar no Chrome

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `extension` deste projeto.
4. Abra **Extensões** na barra do Chrome e clique em **Cupons no Mercado Livre** para abrir o painel lateral.

Se a extensão já estiver instalada, clique em **Recarregar** no cartão dela em `chrome://extensions` para aplicar a atualização.

## Usar o painel

- Cole uma linha de oferta, como `🎟️ 10% OFF acima de R$199: EXEMPLO10`, ou uma mensagem com `Use o cupom: EXEMPLO10`. Se houver um único código na mensagem, a extensão o envia ao colar.
- Se houver vários códigos, escolha **Adicionar** em uma linha ou o botão com a quantidade de cupons, como **Adicionar 11 cupons**. O envio em lote segue a ordem do WhatsApp, uma vez por código distinto.
- Para digitar ou colar um código avulso, use **Adicionar cupom** ou `Ctrl+Enter`.
- Quando o painel pedir login, abra o Mercado Livre e entre na sua conta. Em caso de resultado sem confirmação, consulte **Meus cupons** antes de reenviar.

O painel entrega somente o código ao formulário oficial. O Chrome mantém a sessão existente. Não há servidor local, configuração de tokens ou histórico das mensagens. A extensão usa a guia de cupons já aberta na janela. Se precisar abrir uma guia auxiliar, ela fecha essa guia ao terminar, salvo se você estiver usando a guia naquele momento.

## Verificar

Execute `node --test test/coupons.test.mjs` para conferir o reconhecimento dos códigos, incluindo a mensagem com 11 cupons distintos. Com Chromium instalado, `node --test test/browser.test.mjs` testa a extensão em um perfil descartável com um formulário simulado.

A integração usa o controle **Inserir código** da página e o botão **Inserir** do formulário de cupons. O método, o caminho e os campos da requisição autenticada dependem de uma verificação na sua sessão do Chrome. O próprio Mercado Livre envia o formulário. [Fluxo oficial](https://www.mercadolivre.com.br/blog/mercado-livre-como-encontrar-cupons-descontos-e-ofertas)

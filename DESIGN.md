---
version: alpha
name: Cupons no Mercado Livre
description: Painel lateral para converter mensagens com ofertas em códigos legíveis e acompanhar o envio.
colors:
  paper: '#f4f7f4'
  surface: '#ffffff'
  ink: '#172b28'
  muted: '#506761'
  edge: '#9eb7af'
  action: '#146455'
  error: '#a1302a'
typography:
  sans:
    fontFamily: 'Aptos, system-ui, sans-serif'
  mono:
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace'
rounded:
  DEFAULT: '0.625rem'
spacing:
  page-max: '37rem'
components:
  button: {}
  textarea: {}
  status: {}
  coupons: {}
---

# Cupons no Mercado Livre

## Overview

Painel de trabalho em português brasileiro para colar mensagens e enviar códigos no Chrome e no Firefox. A lista usa linhas pontilhadas de bilhete para evidenciar a passagem da mensagem para os códigos. [Estilos do painel](extension/panel/panel.css)

## Colors

Fundo verde-claro, controles brancos e tinta escura mantêm a atenção no texto. Verde escuro marca ações e confirmações. Vermelho marca erros com texto descritivo. Os tokens em CSS são a fonte dos valores usados no painel.

## Typography

Aptos e a fonte do sistema atendem aos rótulos. A família monoespaçada destaca os caracteres do cupom e permite comparar códigos parecidos sem depender da cor.

## Layout

Uma coluna fluida contém entrada, códigos, envio e resultado. A página rola quando a lista cresce. Códigos longos podem quebrar no espaço disponível.

## Elevation & Depth

Bordas definem a entrada e a lista sobre o fundo. O painel dispensa sombras e sobreposições.

## Shapes

Os controles compartilham cantos arredondados. Divisórias pontilhadas marcam os limites entre cupons.

## Components

A área de texto aceita colagem e mostra os códigos extraídos. O envio de um ou vários cupons começa pela ativação do botão correspondente. A região de status anuncia progresso e resultado por texto e mantém o foco no fluxo de colagem.

## Do's and Don'ts

- Preserve a ordem e a grafia dos códigos extraídos.
- Mostre confirmação após um sinal positivo do Mercado Livre.

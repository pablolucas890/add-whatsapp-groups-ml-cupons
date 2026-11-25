import assert from 'node:assert/strict';
import test from 'node:test';
import { isCouponCode, parseCoupons } from '../extension/coupons.mjs';

test('extrai os 11 cupons distintos do exemplo recebido pelo WhatsApp', () => {
  const message = [
    '🚨 NOVOS CUPONS MERCADO LIVRE',
    '',
    '🎟️ 10% OFF acima de R$199, limitado a R$100: MELIAGORA ',
    '🎟️ R$250 OFF acima de R$2.499: LIVREHOJE',
    '🎟️ R$30 OFF em R$159: TODOSITE2511',
    '🎟️ R$50 OFF em R$399: SITETODO2511',
    '🎟️ R$220 OFF em R$1.299: TODO2511SITE',
    '🎟️ R$75 OFF acima de R$499: 75MAIS1125MELI (Exclusivo para assinantes Meli+)',
    '🎟️ R$200 OFF acima de R$1.599: TECH2411 (Celular, PC e Tech)',
    '🎟️ 10% OFF acima de R$199, limitado a R$200: ELETROTECHMELI (Tecnologia e Eletrodomésticos)',
    '🎟️ 18% OFF acima de R$199, limitado a R$80: OBRASEGURA (Construção e Indústria)',
    '🎟️ 18% OFF acima de R$199, limitado a R$80: OFFAUTO (Auto partes)',
    '🎟️ 15% OFF acima de R$199, limitado a R$40: VIVERML (Saúde)',
    '',
    'A PROMO DO LADY MILLION',
    'Rabanne Lady Million EDP 80ml',
    '💵 De R$868 por R$429 em 10x sem juros',
    '🎟️ Com o cupom 75MAIS1125MELI (Para assinantes Meli+)',
    '',
    'Moto g47 5G 256GB, 4GB RAM, câmera 50 MP Sony LYTIA 600, Tela 6.7 FHD+ 120hz, NFC, IP64',
    'Por apenas: R$1.165,50 😍',
    'Use o cupom: TODO2511SITE',
    '🛒 Link da compra: https://meli.la/2opkGUS',
  ];
  const expected = {
    isMessage: true,
    codes: [
      'MELIAGORA', 'LIVREHOJE', 'TODOSITE2511', 'SITETODO2511', 'TODO2511SITE',
      '75MAIS1125MELI', 'TECH2411', 'ELETROTECHMELI', 'OBRASEGURA', 'OFFAUTO', 'VIVERML',
    ],
  };
  assert.deepEqual(parseCoupons(message.join('\n')), expected);
  assert.deepEqual(parseCoupons(message.join('\\\r\n')), expected);
});

test('reconhece rótulos e formatação do WhatsApp, preservando o código original', () => {
  assert.deepEqual(parseCoupons('*Use o cupom:* *Meli-10*\n🎟️ Com o cupom Meli-10 (Meli+)'), {
    codes: ['Meli-10'], isMessage: true,
  });
  assert.deepEqual(parseCoupons('Cupom: `OFERTA_20`'), { codes: ['OFERTA_20'], isMessage: true });
  assert.deepEqual(parseCoupons('Código do cupom: _OFERTA_20_'), { codes: ['OFERTA_20'], isMessage: true });
});

test('aceita um código avulso para envio manual', () => {
  assert.deepEqual(parseCoupons('  TODOSITE2511  '), { codes: ['TODOSITE2511'], isMessage: false });
  assert.equal(isCouponCode(null), false);
  assert.equal(isCouponCode('a'.repeat(81)), false);
});

test('ignora preços, URLs, especificações e texto sem código identificável', () => {
  const inputs = [
    '', 'https://meli.la/2opkGUS', 'Por apenas: R$1.165,50 😍', 'Moto g47 5G 256GB',
    'Cupom: https://meli.la/2opkGUS', 'Novo código do cupom em breve', '🎟️ Tudo OFF: promoção final',
  ];
  for (const input of inputs) assert.deepEqual(parseCoupons(input), { codes: [], isMessage: false });
});

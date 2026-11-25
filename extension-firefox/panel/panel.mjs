import { parseCoupons } from '../coupons.mjs';
import { COUPONS_URL } from '../mercado-livre.mjs';

const api = globalThis.browser ?? globalThis.chrome;
const form = document.querySelector('form');
const field = document.querySelector('textarea');
const list = document.querySelector('.coupons');
const submit = document.querySelector('.submit');
const status = document.querySelector('.status');
const marketLink = document.querySelector('.market-link');
marketLink.href = COUPONS_URL;

const messages = {
  added: 'Cupom adicionado.',
  'already-added': 'O Mercado Livre já registrou esse cupom.',
  'signed-out': 'Entre na sua conta do Mercado Livre e tente novamente.',
  unavailable: 'Não consegui abrir o formulário de cupons. Confira se você está conectado ao Mercado Livre.',
  'timed-out': 'O formulário de cupons não ficou disponível a tempo.',
  unconfirmed: 'O Mercado Livre não confirmou o envio. Confira em Meus cupons antes de tentar de novo.',
  busy: 'Já há um cupom em andamento. Aguarde e tente de novo.',
};
const rejectionMessages = {
  expired: 'O Mercado Livre informou que o cupom expirou.',
  invalid: 'O Mercado Livre informou que o código é inválido.',
  unavailable: 'O Mercado Livre informou que o cupom está indisponível.',
};

function outcomeText(result) {
  if (result.state === 'rejected') return rejectionMessages[result.reason] ?? 'O Mercado Livre recusou o cupom.';
  return messages[result.state] ?? messages.unconfirmed;
}

function wasAdded(result) {
  return result?.state === 'added' || result?.state === 'already-added';
}

const outcomes = new Map();
let codes = [];
let busy = false;

function announce(message, tone = 'info', showLink = false) {
  status.textContent = message;
  status.dataset.tone = tone;
  marketLink.hidden = !showLink;
}

function renderCoupons() {
  const remaining = codes.filter((code) => !wasAdded(outcomes.get(code)));
  submit.disabled = busy || !remaining.length;
  submit.textContent = remaining.length > 1 ? `Adicionar ${remaining.length} cupons` : 'Adicionar cupom';
  field.readOnly = busy;
  list.hidden = !codes.length;

  list.replaceChildren(...codes.map((code) => {
    const item = document.createElement('li');
    const details = document.createElement('div');
    const label = document.createElement('code');
    label.className = 'coupon-code';
    label.textContent = code;
    details.append(label);

    const outcome = outcomes.get(code);
    if (outcome) {
      const caption = document.createElement('span');
      caption.className = 'coupon-result';
      caption.dataset.tone = wasAdded(outcome) ? 'success' : 'error';
      caption.textContent = outcomeText(outcome);
      details.append(caption);
    }
    item.append(details);

    if (codes.length > 1 && !wasAdded(outcome)) {
      const button = document.createElement('button');
      button.className = 'single';
      button.type = 'button';
      button.disabled = busy;
      button.textContent = 'Adicionar';
      button.setAttribute('aria-label', `Adicionar cupom ${code}`);
      button.addEventListener('click', () => void sendCoupons([code]));
      item.append(button);
    }
    return item;
  }));
}

function readMessage() {
  const parsed = parseCoupons(field.value);
  const isInvalid = field.value.trim() && !parsed.codes.length;
  if (isInvalid) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
  field.setAttribute('aria-describedby', isInvalid ? 'message-help message-status' : 'message-help');
  outcomes.clear();
  codes = parsed.codes;
  renderCoupons();

  if (isInvalid) announce('Nenhum cupom encontrado. Confira o texto ou digite o código.', 'error');
  else if (codes.length > 1) announce(`${codes.length} cupons encontrados.`);
  else announce('');
  return parsed;
}

async function sendCoupons(selected) {
  if (busy || !selected.length) return;
  busy = true;
  renderCoupons();

  const canContinue = new Set(['added', 'already-added', 'rejected']);
  try {
    for (const code of selected) {
      announce(`Enviando ${code}…`);
      const result = await api.runtime.sendMessage({ type: 'apply-coupon', code })
        .catch(() => ({ state: 'unconfirmed' }));
      const outcome = result ?? { state: 'unconfirmed' };
      outcomes.set(code, outcome);
      renderCoupons();
      if (!canContinue.has(outcome.state)) {
        const showLink = ['signed-out', 'unavailable', 'timed-out', 'unconfirmed'].includes(outcome.state);
        announce(`${code} · ${outcomeText(outcome)}`, 'error', showLink);
        return;
      }
    }

    if (selected.length === 1) {
      const outcome = outcomes.get(selected[0]);
      announce(`${selected[0]} · ${outcomeText(outcome)}`, wasAdded(outcome) ? 'success' : 'error');
      if (codes.length === 1 && wasAdded(outcome)) {
        field.value = '';
        field.removeAttribute('aria-invalid');
        codes = [];
        outcomes.clear();
      }
    } else {
      const accepted = selected.filter((code) => wasAdded(outcomes.get(code))).length;
      const rejected = selected.length - accepted;
      const confirmedLabel = accepted === 1 ? 'confirmado' : 'confirmados';
      const rejectedLabel = rejected === 1 ? 'recusado' : 'recusados';
      announce(`${accepted} ${confirmedLabel} · ${rejected} ${rejectedLabel}.`, rejected ? 'error' : 'success');
    }
  } finally {
    busy = false;
    renderCoupons();
    field.focus();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void sendCoupons(codes.filter((code) => !wasAdded(outcomes.get(code))));
});

field.addEventListener('input', readMessage);
field.addEventListener('paste', (event) => {
  if (busy || !event.clipboardData) return;
  const text = event.clipboardData.getData('text/plain');
  if (!text) return;
  event.preventDefault();
  field.value = text;
  const parsed = readMessage();
  if (parsed.isMessage && parsed.codes.length === 1) void sendCoupons(parsed.codes);
});

field.addEventListener('keydown', (event) => {
  if (event.ctrlKey && event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

field.focus();

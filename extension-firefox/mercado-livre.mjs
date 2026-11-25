export const COUPONS_URL = 'https://www.mercadolivre.com.br/cupons';

// Chrome serializes this function when it injects it into the coupon tab.
export function interactWithCoupons({ origin, step, code, previous, reopening }) {
  const isCouponsPath = (path) => /^\/cupons(?:\/|$)/.test(path);
  const normalize = (value) => value.trim().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ').toLowerCase();
  const visible = (element) => element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === 'visible';
  const findVisible = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
  const actions = () => findVisible(document, 'button, a[href], [role="button"], input[type="submit"]');
  const matchesLabel = (element, label) => [element.getAttribute('aria-label'), element.value, element.innerText]
    .some((value) => typeof value === 'string' && normalize(value) === label);
  const hasMyCouponsHeading = () => findVisible(document, 'h1, h2, [role="heading"]')
    .some((element) => normalize(element.innerText ?? '') === 'meus cupons');
  const feedback = () => findVisible(document, [
    '[role="alert"]', '[role="status"]', '[aria-live]', '.andes-form-control__message',
    '.andes-message__text', '.andes-snackbar__text', 'main h1', 'main h2', '[role="dialog"] p',
  ].join(', ')).map((element) => normalize(element.innerText ?? '')).filter((text) => text && text.length <= 240);

  if (location.origin !== origin) return { state: 'unavailable' };
  if (findVisible(document, 'form input[type="password"]').length) return { state: 'signed-out' };
  if (!isCouponsPath(location.pathname)) {
    return { state: /\b(?:login|signin|identification|registration|lgz)\b/i.test(location.pathname) ? 'signed-out' : 'unavailable' };
  }

  function couponForm() {
    const selector = 'input:not([type]), input[type="text"], input[type="search"]';
    const matches = [];
    for (const button of actions()) {
      const hasCouponLabel = matchesLabel(button, 'adicionar cupom');
      if (!hasCouponLabel && !matchesLabel(button, 'inserir')) continue;

      const dialog = button.closest('form, dialog, [role="dialog"], [aria-modal="true"], .andes-modal');
      // The short label is only meaningful beside a named coupon input.
      const scope = dialog ?? (hasCouponLabel ? document : button.parentElement?.parentElement);
      if (!dialog && !hasCouponLabel && (!scope || scope.matches('html, body, main, header, nav, footer'))) continue;
      const inputs = findVisible(scope ?? document, selector).filter((input) => !input.disabled && !input.readOnly);
      const labels = hasCouponLabel ? /cupom|cupon|coupon|codigo|\bcode\b/ : /cupom|cupon|coupon/;
      const named = inputs.filter((input) => isCouponInput(input, labels));
      const candidates = named.length ? named : dialog && hasCouponLabel ? inputs : [];
      if (candidates.length === 1) matches.push({ button, input: candidates[0] });
    }
    return matches.length === 1 ? matches[0] : null;
  }

  function isCouponInput(input, labels) {
    const names = [input.placeholder, input.getAttribute('aria-label'), input.name, input.id];
    const labelledBy = input.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
    names.push(...labelledBy.map((id) => document.getElementById(id)?.textContent));
    names.push(...[...(input.labels ?? [])].map((label) => label.textContent));
    return names.some((name) => name && labels.test(normalize(name)));
  }

  function myCouponsPage() {
    const link = actions().find((element) => element instanceof HTMLAnchorElement && matchesLabel(element, 'meus cupons'));
    if (!link) return null;
    const url = new URL(link.href);
    return url.origin === origin && isCouponsPath(url.pathname) ? url.pathname + url.search + url.hash : null;
  }

  if (step === 'result') {
    const newFeedback = feedback().filter((text) => !previous.messages.includes(text));
    if (newFeedback.some((text) => /(?:cupom|codigo).{0,60}(?:ja (?:foi )?(?:adicionado|resgatado|ativado)|ja esta ativo)/.test(text))) {
      return { state: 'already-added' };
    }
    if (newFeedback.some((text) => /expirad|vencid|fora (?:do|de) prazo/.test(text))) {
      return { state: 'rejected', reason: 'expired' };
    }
    if (newFeedback.some((text) => /invalid|nao (?:existe|encontramos|foi encontrado|e valido)|incorret/.test(text))) {
      return { state: 'rejected', reason: 'invalid' };
    }
    if (newFeedback.some((text) => /esgotad|nao disponivel|indisponivel|limite (?:de |foi )?atingido/.test(text))) {
      return { state: 'rejected', reason: 'unavailable' };
    }
    if (newFeedback.some((text) => /nao (?:foi possivel|conseguimos).{0,70}(?:adicionar|resgatar)|(?:cupom|codigo).{0,100}(?:exclusivo|nao se aplica|nao elegivel|ja (?:foi )?usado)/.test(text))) {
      return { state: 'rejected' };
    }
    if (newFeedback.some((text) => /(?:^|[.!]\s+)(?:o |seu )?cupom (?:foi )?(?:adicionado|resgatado|ativado)\b/.test(text) && !/\bnao\b/.test(text))) {
      return { state: 'added' };
    }

    const route = location.pathname + location.search + location.hash;
    if (route !== previous.route && hasMyCouponsHeading() && (route === previous.destination || !previous.onMyCoupons)) {
      return { state: 'added' };
    }

    return { state: 'waiting' };
  }

  const form = couponForm();
  if (step === 'open' && !form) {
    const openers = actions().filter((element) => matchesLabel(element, 'inserir codigo'));
    if (!openers.length && !reopening && hasMyCouponsHeading()) return { state: 'my-coupons' };
    if (openers.length !== 1 || openers[0].disabled) return { state: 'waiting' };
    if (openers[0] instanceof HTMLAnchorElement) {
      const url = new URL(openers[0].href);
      if (url.origin !== origin || !isCouponsPath(url.pathname) || openers[0].target === '_blank') {
        return { state: 'unavailable' };
      }
    }
    openers[0].click();
    return { state: 'opened' };
  }
  if (step === 'open') return { state: 'opened' };
  if (!form) return { state: 'waiting' };

  if (step === 'fill') {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setValue.call(form.input, code);
    form.input.dispatchEvent(new Event('input', { bubbles: true }));
    form.input.dispatchEvent(new Event('change', { bubbles: true }));
    return { state: 'filled' };
  }

  if (form.input.value !== code || form.button.disabled || form.button.getAttribute('aria-disabled') === 'true') {
    return { state: 'waiting' };
  }

  if (step === 'prepare') {
    return {
      state: 'ready',
      baseline: {
        route: location.pathname + location.search + location.hash,
        destination: myCouponsPage(),
        onMyCoupons: hasMyCouponsHeading(),
        messages: feedback(),
      },
    };
  }
  if (step === 'submit') {
    if (location.pathname + location.search + location.hash !== previous.route) return { state: 'unavailable' };
    form.button.click();
    return { state: 'submitted' };
  }
  return { state: 'waiting' };
}

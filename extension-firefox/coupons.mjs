const codePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const couponLabel = /^(?:(?:use\s+o\s+cupom|cupom|c[oó]digo(?:\s+do\s+cupom)?)\s*:\s*|com\s+o\s+cupom(?:\s*:\s*|\s+))/i;
const discountEnding = /^(?:R\$\s*[\d.,]+|[\d.,]+\s*%)\s*OFF\b[^:]*:\s*/i;

export function isCouponCode(value) {
  return typeof value === 'string' && codePattern.test(value);
}

function unwrapCode(value) {
  const trimmed = value.trim();
  const wrapper = trimmed.match(/^(`{1,3}|\*{1,2}|_|~)(.+)\1$/);
  const code = wrapper ? wrapper[2] : trimmed;
  return isCouponCode(code) ? code : null;
}

function couponFromLine(rawLine) {
  const line = rawLine.trim().replace(/\\$/, '').trim().replace(/^[*`~]+/, '');
  const ticket = /^🎟\uFE0F?\s*/u.exec(line);
  const text = line.slice(ticket?.[0].length ?? 0).replace(/^[*`~]+/, '');
  const label = couponLabel.exec(text);
  const discount = ticket && discountEnding.exec(text);
  const prefix = label ?? discount;
  if (!prefix) return null;

  // WhatsApp may style the whole line, just the label, or just the code.
  const tail = text.slice(prefix.index + prefix[0].length).replace(/\s+\(.*$/, '').trim();
  const plainTail = tail.replace(/^[*`~]+\s+/, '');
  return unwrapCode(plainTail) ?? unwrapCode(plainTail.replace(/[*`~]+$/, ''));
}

/** @returns {{ codes: string[], isMessage: boolean }} */
export function parseCoupons(text) {
  const lines = text.split(/\r\n?|\n/);
  const codes = [...new Set(lines.map(couponFromLine).filter(Boolean))];
  if (codes.length) return { codes, isMessage: true };

  const standalone = unwrapCode(text);
  return { codes: standalone ? [standalone] : [], isMessage: false };
}

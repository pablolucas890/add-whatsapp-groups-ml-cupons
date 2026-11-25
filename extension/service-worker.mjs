import { isCouponCode } from './coupons.mjs';
import { COUPONS_URL, interactWithCoupons } from './mercado-livre.mjs';

const origin = new URL(COUPONS_URL).origin;
const formTimeout = 15_000;
const resultTimeout = 18_000;
const pollInterval = 300;
const panelUrl = chrome.runtime.getURL('panel/index.html');

async function inspectTab(tabId, options) {
  try {
    const [execution] = await chrome.scripting.executeScript({
      target: { tabId },
      func: interactWithCoupons,
      args: [{ origin, ...options }],
    });
    return execution?.result ?? { state: 'waiting' };
  } catch (injectionError) {
    // A navigation can destroy the document while an injection is in progress.
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete' && tab.url && new URL(tab.url).origin !== origin) {
      return { state: 'unavailable' };
    }
    if (!tab.url && tab.status === 'complete') return { state: 'unavailable' };
    if (tab.status === 'unloaded') throw injectionError;
    return { state: 'waiting' };
  }
}

async function waitForPage(tabId, options, deadline) {
  while (Date.now() < deadline) {
    const result = await inspectTab(tabId, options);
    if (result.state !== 'waiting') return result;
    await new Promise((resolve) => setTimeout(resolve, pollInterval));
  }
  return { state: 'timed-out' };
}

async function findCouponForm(tabId, code) {
  const deadline = Date.now() + formTimeout;
  let opened = await waitForPage(tabId, { step: 'open' }, deadline);
  if (opened.state === 'my-coupons') {
    await chrome.tabs.update(tabId, { url: COUPONS_URL });
    opened = await waitForPage(tabId, { step: 'open', reopening: true }, deadline);
  }
  if (opened.state !== 'opened') return opened;
  const filled = await waitForPage(tabId, { step: 'fill', code }, deadline);
  if (filled.state !== 'filled') return filled;
  return waitForPage(tabId, { step: 'prepare', code }, deadline);
}

async function selectCouponTab() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const couponTabs = tabs.filter((tab) => {
    const address = tab.pendingUrl ?? tab.url;
    if (!address || tab.discarded || tab.frozen) return false;
    const url = new URL(address);
    return url.origin === origin && /^\/cupons(?:\/|$)/.test(url.pathname);
  });
  const existing = couponTabs.find((tab) => tab.active) ?? couponTabs[0];
  if (existing) {
    const url = new URL(existing.pendingUrl ?? existing.url);
    if (!/^\/cupons\/?$/.test(url.pathname)) await chrome.tabs.update(existing.id, { url: COUPONS_URL });
    return { id: existing.id, temporary: false };
  }

  const created = await chrome.tabs.create({ url: COUPONS_URL, active: false });
  return { id: created.id, temporary: true };
}

async function applyCoupon(code) {
  let tab;
  let attempted = false;
  try {
    tab = await selectCouponTab();
    const tabId = tab.id;
    const prepared = await findCouponForm(tabId, code);
    if (prepared.state !== 'ready') return prepared;

    const previous = prepared.baseline;
    attempted = true;
    // Send just once, even if the page navigates before Chrome returns a reply.
    const submission = await inspectTab(tabId, { step: 'submit', code, previous });
    if (submission.state === 'signed-out') return submission;
    const result = await waitForPage(tabId, { step: 'result', previous }, Date.now() + resultTimeout);
    return ['waiting', 'timed-out', 'unavailable'].includes(result.state) ? { state: 'unconfirmed' } : result;
  } catch {
    return { state: attempted ? 'unconfirmed' : 'unavailable' };
  } finally {
    if (tab?.temporary && typeof tab.id === 'number') {
      // If the user switched to the working tab, leave it available for inspection.
      const current = await chrome.tabs.get(tab.id).catch(() => null);
      if (current && !current.active) await chrome.tabs.remove(tab.id).catch(() => undefined);
    }
  }
}

function configurePanel() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));
}

function listenForCoupons() {
  let busy = false;

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.url !== panelUrl || message?.type !== 'apply-coupon' || !isCouponCode(message.code)) return false;
    if (busy) {
      respond({ state: 'busy' });
      return false;
    }

    busy = true;
    void applyCoupon(message.code).then(
      (result) => {
        busy = false;
        respond(result);
      },
      () => {
        busy = false;
        respond({ state: 'unconfirmed' });
      },
    );
    return true;
  });
}

chrome.runtime.onInstalled.addListener(configurePanel);
chrome.runtime.onStartup.addListener(configurePanel);
listenForCoupons();

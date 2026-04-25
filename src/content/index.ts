import type { RuntimeMessage, RuntimeResponse } from "../shared/messages";
import { getChatContext } from "../shared/platforms";
import { LockOverlay } from "./lock-overlay";
import { SidebarProtection } from "./sidebar-protection";

const NAVIGATION_EVENT = "ai-chat-vault:navigation";
const PREFLIGHT_ATTRIBUTE = "data-ai-chat-vault-preflight";
const PREFLIGHT_STYLE_ID = "ai-chat-vault-preflight-style";
const PREFLIGHT_HOST_ID = "ai-chat-vault-preflight-host";

const overlay = new LockOverlay();
const sidebarProtection = new SidebarProtection();

let lastKnownUrl = window.location.href;
let preflightHost: HTMLDivElement | null = null;

async function sendRuntimeMessage(message: RuntimeMessage): Promise<RuntimeResponse | null> {
  try {
    return (await chrome.runtime.sendMessage(message)) as RuntimeResponse;
  } catch (error) {
    console.warn("AI Chat Vault: runtime message failed.", error);
    return null;
  }
}

function ensurePreflightStyle(): void {
  if (document.getElementById(PREFLIGHT_STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = PREFLIGHT_STYLE_ID;
  style.textContent = `
    html[${PREFLIGHT_ATTRIBUTE}="true"] {
      overflow: hidden !important;
      background: #0b1020 !important;
    }

    html[${PREFLIGHT_ATTRIBUTE}="true"] body {
      overflow: hidden !important;
    }

    html[${PREFLIGHT_ATTRIBUTE}="true"] body > * {
      visibility: hidden !important;
    }

    html[${PREFLIGHT_ATTRIBUTE}="true"] #${PREFLIGHT_HOST_ID} {
      visibility: visible !important;
    }
  `;

  document.documentElement.appendChild(style);
}

function ensurePreflightHost(): void {
  if (preflightHost) {
    return;
  }

  const host = document.createElement("div");
  host.id = PREFLIGHT_HOST_ID;
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.zIndex = "2147483646";
  host.style.display = "grid";
  host.style.placeItems = "center";
  host.style.padding = "24px";
  host.style.background =
    "radial-gradient(circle at top, rgba(76,125,255,0.2), transparent 36%), rgba(8, 11, 21, 0.98)";
  host.style.color = "#f5f7fb";
  host.style.fontFamily = "system-ui, sans-serif";
  host.textContent = "Checking AI Chat Vault...";

  document.documentElement.appendChild(host);
  preflightHost = host;
}

function showPreflightBlocker(): void {
  ensurePreflightStyle();
  ensurePreflightHost();
  document.documentElement.setAttribute(PREFLIGHT_ATTRIBUTE, "true");
}

function hidePreflightBlocker(): void {
  document.documentElement.setAttribute(PREFLIGHT_ATTRIBUTE, "false");
  preflightHost?.remove();
  preflightHost = null;
}

async function requestSessionUnlock(password: string): Promise<{ ok: boolean; error?: string }> {
  const response = await sendRuntimeMessage({
    type: "REQUEST_SESSION_UNLOCK",
    password
  } satisfies RuntimeMessage);

  if (!response) {
    return {
      ok: false,
      error: "Unable to contact AI Chat Vault. Reload the page and try again."
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: response.error
    };
  }

  await refreshLockState();
  return { ok: true };
}

async function refreshLockState(): Promise<void> {
  const context = getChatContext();
  const shouldBlockBeforeCheck = context.platform !== null && context.chatId !== null;

  if (shouldBlockBeforeCheck) {
    showPreflightBlocker();
  } else {
    hidePreflightBlocker();
  }

  if (!context.platform) {
    overlay.detach();
    sidebarProtection.stop();
    hidePreflightBlocker();
    return;
  }

  try {
    await sidebarProtection.start(context.platform);

    const response = await sendRuntimeMessage({
      type: "GET_POPUP_STATUS",
      context
    } satisfies RuntimeMessage);

    if (!response || !response.ok || !("status" in response)) {
      overlay.detach();
      hidePreflightBlocker();
      return;
    }

    if (
      response.status.isLocked &&
      response.status.passwordConfigured &&
      !response.status.isSessionUnlocked
    ) {
      overlay.attach({
        platform: context.platform,
        passwordConfigured: response.status.passwordConfigured,
        title: context.title,
        onUnlock: requestSessionUnlock
      });
      hidePreflightBlocker();
      return;
    }

    overlay.detach();
    hidePreflightBlocker();
  } catch {
    overlay.detach();
    hidePreflightBlocker();
  }
}

function handlePotentialNavigation(): void {
  if (window.location.href === lastKnownUrl) {
    return;
  }

  lastKnownUrl = window.location.href;
  void refreshLockState();
}

function installNavigationObserver(): void {
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  history.pushState = function pushState(...args: Parameters<History["pushState"]>) {
    originalPushState(...args);
    window.dispatchEvent(new Event(NAVIGATION_EVENT));
  };

  history.replaceState = function replaceState(...args: Parameters<History["replaceState"]>) {
    originalReplaceState(...args);
    window.dispatchEvent(new Event(NAVIGATION_EVENT));
  };

  window.addEventListener("popstate", handlePotentialNavigation);
  window.addEventListener("hashchange", handlePotentialNavigation);
  window.addEventListener(NAVIGATION_EVENT, handlePotentialNavigation);
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (message.type === "GET_CHAT_CONTEXT") {
    sendResponse({ ok: true, context: getChatContext() } satisfies RuntimeResponse);
    return false;
  }

  if (message.type === "REFRESH_LOCK_STATE") {
    void refreshLockState()
      .then(() => {
        sendResponse({ ok: true, message: "Lock state refreshed." } satisfies RuntimeResponse);
      })
      .catch((error: unknown) => {
        const messageText = error instanceof Error ? error.message : "Unknown content error.";
        sendResponse({ ok: false, error: messageText } satisfies RuntimeResponse);
      });

    return true;
  }

  return false;
});

installNavigationObserver();
void refreshLockState();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    void refreshLockState();
  });
}

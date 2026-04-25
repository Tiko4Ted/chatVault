import type { RuntimeMessage, RuntimeResponse } from "../shared/messages";
import type { ChatContext, PopupStatus } from "../shared/types";

const platformValue = document.getElementById("platformValue") as HTMLSpanElement;
const chatValue = document.getElementById("chatValue") as HTMLSpanElement;
const chatStatusValue = document.getElementById("chatStatusValue") as HTMLSpanElement;
const sessionStatusValue = document.getElementById("sessionStatusValue") as HTMLSpanElement;
const messageBanner = document.getElementById("messageBanner") as HTMLDivElement;
const unlockForm = document.getElementById("unlockForm") as HTMLFormElement;
const passwordInput = document.getElementById("passwordInput") as HTMLInputElement;
const lockChatButton = document.getElementById("lockChatButton") as HTMLButtonElement;
const unlockSessionButton = document.getElementById("unlockSessionButton") as HTMLButtonElement;
const lockNowButton = document.getElementById("lockNowButton") as HTMLButtonElement;
const settingsLink = document.getElementById("settingsLink") as HTMLAnchorElement;

interface PopupViewState {
  context: ChatContext | null;
  status: PopupStatus | null;
}

let currentViewState: PopupViewState = {
  context: null,
  status: null
};

let isBusy = false;

function setBusy(nextBusy: boolean): void {
  isBusy = nextBusy;
  const status = currentViewState.status;
  const canLockChat =
    Boolean(status?.platform && status.chatId && status.passwordConfigured) &&
    !status?.isLocked &&
    !nextBusy;
  const canUnlock = Boolean(status?.passwordConfigured) && !status?.isSessionUnlocked && !nextBusy;
  const canLockNow = !nextBusy && Boolean(status);

  lockChatButton.disabled = !canLockChat;
  unlockSessionButton.disabled = !canUnlock;
  lockNowButton.disabled = !canLockNow;
  passwordInput.disabled = !canUnlock;
}

function setBanner(message: string, variant: "muted" | "success" | "error"): void {
  messageBanner.textContent = message;
  messageBanner.dataset.variant = variant;
}

function formatPlatform(platform: PopupStatus["platform"]): string {
  if (!platform) {
    return "Unsupported";
  }

  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

async function getActiveTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

async function notifyActiveTabToRefresh(): Promise<void> {
  const tabId = await getActiveTabId();

  if (!tabId) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "REFRESH_LOCK_STATE"
    } satisfies RuntimeMessage);
  } catch {
    // Ignore unsupported tabs or tabs where the content script is unavailable.
  }
}

async function getActiveChatContext(): Promise<ChatContext | null> {
  const tabId = await getActiveTabId();

  if (!tabId) {
    return null;
  }

  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "GET_CHAT_CONTEXT"
    } satisfies RuntimeMessage)) as RuntimeResponse;

    if (!response.ok || !("context" in response)) {
      return null;
    }

    return response.context;
  } catch {
    return null;
  }
}

function renderState(context: ChatContext | null, status: PopupStatus | null): void {
  currentViewState = { context, status };

  if (!context) {
    platformValue.textContent = "Unsupported";
    chatValue.textContent = "Open a supported AI chat";
    chatStatusValue.textContent = "Unavailable";
    chatStatusValue.dataset.state = "locked";
    sessionStatusValue.textContent = "Unavailable";
    sessionStatusValue.dataset.state = "locked";
    unlockForm.classList.add("hidden");
    setBusy(false);
    setBanner("Open ChatGPT, Claude, or Gemini to use AI Chat Vault.", "muted");
    return;
  }

  if (!status) {
    platformValue.textContent = context.platform ? formatPlatform(context.platform) : "Unsupported";
    chatValue.textContent = context.chatId ? context.title || context.chatId : "No active chat";
    chatStatusValue.textContent = "Unavailable";
    chatStatusValue.dataset.state = "locked";
    sessionStatusValue.textContent = "Unavailable";
    sessionStatusValue.dataset.state = "locked";
    unlockForm.classList.add("hidden");
    setBusy(false);
    setBanner("Unable to load vault state for this tab.", "error");
    return;
  }

  platformValue.textContent = formatPlatform(status.platform);
  chatValue.textContent = context.chatId ? context.title || context.chatId : "No active chat";
  chatStatusValue.textContent = status.isLocked ? "Locked" : "Unlocked";
  chatStatusValue.dataset.state = status.isLocked ? "locked" : "unlocked";
  sessionStatusValue.textContent = status.isSessionUnlocked ? "Unlocked" : "Locked";
  sessionStatusValue.dataset.state = status.isSessionUnlocked ? "unlocked" : "locked";

  if (!status.passwordConfigured) {
    unlockForm.classList.add("hidden");
    setBanner("Set up a vault password in Settings before locking chats.", "muted");
  } else if (status.isSessionUnlocked) {
    unlockForm.classList.add("hidden");
    setBanner("Vault session is currently unlocked on this browser.", "success");
  } else {
    unlockForm.classList.remove("hidden");
    setBanner("Enter your vault password to unlock the current session.", "muted");
  }

  if (context.platform && !context.chatId) {
    setBanner("Open a specific chat to use Lock This Chat.", "muted");
  }

  setBusy(false);
}

async function refreshPopup(): Promise<PopupViewState> {
  const context = await getActiveChatContext();

  if (!context) {
    renderState(null, null);
    return { context: null, status: null };
  }

  const response = (await chrome.runtime.sendMessage({
    type: "GET_POPUP_STATUS",
    context
  } satisfies RuntimeMessage)) as RuntimeResponse;

  if (!response.ok || !("status" in response)) {
    renderState(context, null);
    return { context, status: null };
  }

  renderState(context, response.status);
  return { context, status: response.status };
}

async function handleLockChat(): Promise<void> {
  const { context, status } = currentViewState;

  if (!context || !status?.platform || !status.chatId) {
    setBanner("Open a supported chat before locking it.", "error");
    return;
  }

  if (!status.passwordConfigured) {
    setBanner("Set up a vault password in Settings before locking chats.", "error");
    return;
  }

  if (status.isLocked) {
    setBanner("This chat is already locked.", "muted");
    return;
  }

  setBusy(true);
  setBanner("Locking current chat...", "muted");

  try {
    const response = (await chrome.runtime.sendMessage({
      type: "LOCK_CURRENT_CHAT",
      context
    } satisfies RuntimeMessage)) as RuntimeResponse;

    if (!response.ok) {
      setBanner(response.error, "error");
      return;
    }

    await notifyActiveTabToRefresh();
    await refreshPopup();
    setBanner("Current chat locked and vault session locked.", "success");
  } finally {
    setBusy(false);
  }
}

async function handleUnlockSession(): Promise<void> {
  const status = currentViewState.status;

  if (!status?.passwordConfigured) {
    setBanner("Vault password has not been configured yet.", "error");
    return;
  }

  if (status.isSessionUnlocked) {
    setBanner("Vault session is already unlocked.", "muted");
    return;
  }

  const password = passwordInput.value.trim();

  if (!password) {
    setBanner("Enter your vault password to unlock the session.", "error");
    passwordInput.focus();
    return;
  }

  setBusy(true);
  setBanner("Unlocking vault session...", "muted");

  try {
    const response = (await chrome.runtime.sendMessage({
      type: "REQUEST_SESSION_UNLOCK",
      password
    } satisfies RuntimeMessage)) as RuntimeResponse;

    if (!response.ok) {
      setBanner(response.error, "error");
      passwordInput.select();
      return;
    }

    passwordInput.value = "";
    await notifyActiveTabToRefresh();
    await refreshPopup();
    setBanner("Vault session unlocked.", "success");
  } finally {
    setBusy(false);
  }
}

async function handleLockNow(): Promise<void> {
  if (!currentViewState.status) {
    setBanner("Open a supported AI tab first.", "error");
    return;
  }

  setBusy(true);
  setBanner("Locking vault session...", "muted");

  try {
    const response = (await chrome.runtime.sendMessage({
      type: "LOCK_SESSION"
    } satisfies RuntimeMessage)) as RuntimeResponse;

    if (!response.ok) {
      setBanner(response.error, "error");
      return;
    }

    await notifyActiveTabToRefresh();
    await refreshPopup();
    setBanner("Vault session locked.", "success");
  } finally {
    setBusy(false);
  }
}

lockChatButton.addEventListener("click", () => {
  void handleLockChat();
});

unlockSessionButton.addEventListener("click", () => {
  void handleUnlockSession();
});

lockNowButton.addEventListener("click", () => {
  void handleLockNow();
});

unlockForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void handleUnlockSession();
});

settingsLink.addEventListener("click", (event) => {
  event.preventDefault();
  void chrome.runtime.openOptionsPage();
});

void refreshPopup();

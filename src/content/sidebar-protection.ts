import { parseChatContext } from "../shared/platforms";
import { getLockedChats } from "../shared/storage";
import type { LockedChat, Platform } from "../shared/types";

const STYLE_ID = "ai-chat-vault-sidebar-protection";
const REDACTED_ATTRIBUTE = "data-ai-chat-vault-redacted";
const ORIGINAL_TEXT_ATTRIBUTE = "data-ai-chat-vault-original-text";
const CHAT_ID_ATTRIBUTE = "data-ai-chat-vault-chat-id";
const LABEL_ATTRIBUTE = "data-ai-chat-vault-label";
const DEFAULT_REDACTED_LABEL = "Locked Chat";

function normalizeText(value: string | null | undefined): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function isElementVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isLikelySidebarAnchor(anchor: HTMLAnchorElement): boolean {
  if (!isElementVisible(anchor)) {
    return false;
  }

  const rect = anchor.getBoundingClientRect();
  const inSidebarContainer = Boolean(
    anchor.closest(
      [
        "aside",
        "nav",
        '[role="navigation"]',
        '[aria-label*="history" i]',
        '[aria-label*="chat" i]',
        '[data-testid*="history" i]',
        '[data-testid*="conversation" i]'
      ].join(",")
    )
  );

  const appearsInLeftRail = rect.left < window.innerWidth * 0.45 && rect.width < window.innerWidth * 0.8;
  return inSidebarContainer || appearsInLeftRail;
}

function isLeafTextElement(element: HTMLElement): boolean {
  if (element.children.length === 0) {
    return true;
  }

  return Array.from(element.children).every((child) => normalizeText(child.textContent).length === 0);
}

function findTitleElement(anchor: HTMLAnchorElement): HTMLElement | null {
  const walker = document.createTreeWalker(anchor, NodeFilter.SHOW_ELEMENT);
  const candidates: HTMLElement[] = [];

  while (walker.nextNode()) {
    const element = walker.currentNode;

    if (!(element instanceof HTMLElement)) {
      continue;
    }

    if (element.matches("svg, path, img, picture")) {
      continue;
    }

    const text = normalizeText(element.textContent);

    if (!text || text.length > 200 || !isLeafTextElement(element)) {
      continue;
    }

    candidates.push(element);
  }

  if (candidates.length === 0) {
    const anchorText = normalizeText(anchor.textContent);
    return anchorText ? anchor : null;
  }

  candidates.sort((left, right) => normalizeText(right.textContent).length - normalizeText(left.textContent).length);
  return candidates[0] ?? null;
}

function extractChatLink(anchor: HTMLAnchorElement, platform: Platform): { chatId: string; url: URL } | null {
  const href = anchor.getAttribute("href");

  if (!href) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }

  const context = parseChatContext(url, "");

  if (context.platform !== platform || !context.chatId) {
    return null;
  }

  return {
    chatId: context.chatId,
    url
  };
}

function restoreTitle(target: HTMLElement): void {
  if (target.dataset.aiChatVaultRedacted !== "true") {
    return;
  }

  const originalText = target.getAttribute(ORIGINAL_TEXT_ATTRIBUTE);

  if (originalText !== null) {
    target.textContent = originalText;
  }

  target.removeAttribute(REDACTED_ATTRIBUTE);
  target.removeAttribute(ORIGINAL_TEXT_ATTRIBUTE);
  target.removeAttribute(CHAT_ID_ATTRIBUTE);
  target.removeAttribute(LABEL_ATTRIBUTE);
}

function redactTitle(target: HTMLElement, chatId: string, label = DEFAULT_REDACTED_LABEL): void {
  if (target.dataset.aiChatVaultRedacted !== "true") {
    target.setAttribute(ORIGINAL_TEXT_ATTRIBUTE, target.textContent ?? "");
  }

  target.textContent = label;
  target.setAttribute(REDACTED_ATTRIBUTE, "true");
  target.setAttribute(CHAT_ID_ATTRIBUTE, chatId);
  target.setAttribute(LABEL_ATTRIBUTE, label);
}

export class SidebarProtection {
  private observer: MutationObserver | null = null;
  private platform: Platform | null = null;
  private lockedChats = new Map<string, LockedChat>();
  private refreshScheduled = false;
  private observerPaused = false;
  private refreshFrameId: number | null = null;
  private storageListener: ((changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) | null =
    null;

  async start(platform: Platform): Promise<void> {
    const platformChanged = this.platform !== platform;
    this.platform = platform;
    this.ensureStyle();

    if (platformChanged) {
      this.restoreAllRedactions();
    }

    this.ensureObserver();
    this.ensureStorageListener();
    await this.refreshLockedChats();
    this.applyProtection();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.observerPaused = false;

    if (this.refreshFrameId !== null) {
      cancelAnimationFrame(this.refreshFrameId);
      this.refreshFrameId = null;
    }

    if (this.storageListener) {
      chrome.storage.onChanged.removeListener(this.storageListener);
      this.storageListener = null;
    }

    this.restoreAllRedactions();
    this.lockedChats.clear();
    this.platform = null;
    document.getElementById(STYLE_ID)?.remove();
  }

  private ensureStyle(): void {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      [${REDACTED_ATTRIBUTE}="true"] {
        filter: blur(0);
        user-select: none;
      }
    `;

    document.documentElement.appendChild(style);
  }

  private ensureObserver(): void {
    if (this.observer) {
      return;
    }

    this.observer = new MutationObserver(() => {
      if (this.observerPaused) {
        return;
      }

      this.scheduleRefresh();
    });

    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  private ensureStorageListener(): void {
    if (this.storageListener) {
      return;
    }

    this.storageListener = (changes, areaName) => {
      if (areaName !== "local" || !changes.lockedChats) {
        return;
      }

      void this.refreshLockedChats()
        .then(() => {
          this.applyProtection();
        })
        .catch((error) => {
          console.warn("AI Chat Vault: unable to refresh sidebar protection.", error);
        });
    };

    chrome.storage.onChanged.addListener(this.storageListener);
  }

  private scheduleRefresh(): void {
    if (this.refreshScheduled) {
      return;
    }

    this.refreshScheduled = true;
    this.refreshFrameId = requestAnimationFrame(() => {
      this.refreshScheduled = false;
      this.refreshFrameId = null;
      try {
        this.applyProtection();
      } catch (error) {
        console.warn("AI Chat Vault: sidebar protection update failed.", error);
      }
    });
  }

  private async refreshLockedChats(): Promise<void> {
    if (!this.platform) {
      this.lockedChats.clear();
      return;
    }

    const lockedChats = await getLockedChats();
    this.lockedChats = new Map(
      lockedChats
        .filter((chat) => chat.platform === this.platform)
        .map((chat) => [chat.chatId, chat] satisfies [string, LockedChat])
    );
  }

  private getCandidateAnchors(): HTMLAnchorElement[] {
    if (!this.platform) {
      return [];
    }

    const platform = this.platform;

    return Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]")).filter((anchor) => {
      if (!isLikelySidebarAnchor(anchor)) {
        return false;
      }

      return extractChatLink(anchor, platform) !== null;
    });
  }

  private applyProtection(): void {
    if (!this.platform) {
      return;
    }

    this.pauseObserver();

    try {
      const platform = this.platform;
      const protectedTargets = new Set<HTMLElement>();

      for (const anchor of this.getCandidateAnchors()) {
        const link = extractChatLink(anchor, platform);

        if (!link) {
          continue;
        }

        const titleElement = findTitleElement(anchor);

        if (!titleElement) {
          continue;
        }

        protectedTargets.add(titleElement);

        if (this.lockedChats.has(link.chatId)) {
          redactTitle(titleElement, link.chatId);
        } else {
          restoreTitle(titleElement);
        }
      }

      for (const element of Array.from(
        document.querySelectorAll<HTMLElement>(`[${REDACTED_ATTRIBUTE}="true"]`)
      )) {
        if (!protectedTargets.has(element)) {
          restoreTitle(element);
        }
      }
    } finally {
      this.resumeObserver();
    }
  }

  private pauseObserver(): void {
    this.observerPaused = true;
    this.observer?.disconnect();
  }

  private resumeObserver(): void {
    if (!this.observer) {
      return;
    }

    this.observerPaused = false;
    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  private restoreAllRedactions(): void {
    this.pauseObserver();

    try {
      for (const element of Array.from(
        document.querySelectorAll<HTMLElement>(`[${REDACTED_ATTRIBUTE}="true"]`)
      )) {
        restoreTitle(element);
      }
    } finally {
      this.resumeObserver();
    }
  }
}

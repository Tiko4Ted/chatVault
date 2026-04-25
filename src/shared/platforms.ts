import type { ChatContext, Platform } from "./types";

const SUPPORTED_PLATFORMS: readonly Platform[] = ["chatgpt", "claude", "gemini"];

type PlatformDefinition = {
  hostnames: readonly string[];
  chatIdPatterns: readonly RegExp[];
};

const PLATFORM_DEFINITIONS: Record<Platform, PlatformDefinition> = {
  chatgpt: {
    hostnames: ["chatgpt.com"],
    chatIdPatterns: [/^\/c\/([^/?#]+)/]
  },
  claude: {
    hostnames: ["claude.ai"],
    chatIdPatterns: [/^\/chat\/([^/?#]+)/, /^\/chats\/([^/?#]+)/]
  },
  gemini: {
    hostnames: ["gemini.google.com"],
    chatIdPatterns: [/^\/app\/([^/?#]+)/, /^\/u\/\d+\/app\/([^/?#]+)/]
  }
};

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, "");
}

function normalizePathname(pathname: string): string {
  if (!pathname) {
    return "/";
  }

  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

function matchChatId(pathname: string, patterns: readonly RegExp[]): string | null {
  const normalizedPathname = normalizePathname(pathname);

  for (const pattern of patterns) {
    const match = normalizedPathname.match(pattern);
    const chatId = match?.[1]?.trim();

    if (chatId) {
      try {
        return decodeURIComponent(chatId);
      } catch {
        return chatId;
      }
    }
  }

  return null;
}

export function detectPlatform(hostname: string): Platform | null {
  const normalizedHostname = normalizeHostname(hostname);

  for (const platform of SUPPORTED_PLATFORMS) {
    if (PLATFORM_DEFINITIONS[platform].hostnames.includes(normalizedHostname)) {
      return platform;
    }
  }

  return null;
}

export function extractChatId(platform: Platform, pathname: string): string | null {
  return matchChatId(pathname, PLATFORM_DEFINITIONS[platform].chatIdPatterns);
}

export function parseChatContext(urlValue: string | URL, title = ""): ChatContext {
  const url = typeof urlValue === "string" ? new URL(urlValue) : urlValue;
  const platform = detectPlatform(url.hostname);
  const chatId = platform ? extractChatId(platform, url.pathname) : null;

  return {
    platform,
    chatId,
    chatUrl: url.toString(),
    title
  };
}

export function getChatContext(urlValue = window.location.href, title = document.title): ChatContext {
  return parseChatContext(urlValue, title);
}

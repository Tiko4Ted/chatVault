import type {
  ChatContext,
  LockedChat,
  Platform,
  PopupStatus,
  VaultSession,
  VaultSettings,
  VaultState
} from "./types";

const SUPPORTED_PLATFORMS: readonly Platform[] = ["chatgpt", "claude", "gemini"];

const STORAGE_KEYS = {
  lockedChats: "lockedChats",
  vaultSettings: "vaultSettings",
  vaultSession: "vaultSession"
} as const;

const DEFAULT_VAULT_SETTINGS: VaultSettings = {
  passwordHash: null,
  salt: null,
  autoLockMinutes: 5
};

const DEFAULT_VAULT_SESSION: VaultSession = {
  isUnlocked: false,
  unlockedAt: null,
  lastActivityAt: null
};

let lockedChatsWriteQueue: Promise<void> = Promise.resolve();

function cloneDefaultSettings(): VaultSettings {
  return structuredClone(DEFAULT_VAULT_SETTINGS);
}

function cloneDefaultSession(): VaultSession {
  return structuredClone(DEFAULT_VAULT_SESSION);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (SUPPORTED_PLATFORMS as readonly string[]).includes(value);
}

function isIsoDateString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function parseLockedChat(value: unknown): LockedChat | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    !isPlatform(value.platform) ||
    typeof value.chatId !== "string" ||
    typeof value.chatUrl !== "string" ||
    typeof value.title !== "string" ||
    !isIsoDateString(value.createdAt) ||
    !isIsoDateString(value.updatedAt)
  ) {
    return null;
  }

  return {
    platform: value.platform,
    chatId: value.chatId,
    chatUrl: value.chatUrl,
    title: value.title,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt
  };
}

function parseVaultSettings(value: unknown): VaultSettings {
  const defaults = cloneDefaultSettings();

  if (!isRecord(value)) {
    return defaults;
  }

  return {
    passwordHash: value.passwordHash === null || typeof value.passwordHash === "string"
      ? value.passwordHash
      : defaults.passwordHash,
    salt: value.salt === null || typeof value.salt === "string" ? value.salt : defaults.salt,
    autoLockMinutes:
      typeof value.autoLockMinutes === "number" && Number.isFinite(value.autoLockMinutes)
        ? value.autoLockMinutes
        : defaults.autoLockMinutes
  };
}

function parseVaultSession(value: unknown): VaultSession {
  const defaults = cloneDefaultSession();

  if (!isRecord(value)) {
    return defaults;
  }

  return {
    isUnlocked: typeof value.isUnlocked === "boolean" ? value.isUnlocked : defaults.isUnlocked,
    unlockedAt:
      value.unlockedAt === null || typeof value.unlockedAt === "string"
        ? value.unlockedAt
        : defaults.unlockedAt,
    lastActivityAt:
      value.lastActivityAt === null || typeof value.lastActivityAt === "string"
        ? value.lastActivityAt
        : defaults.lastActivityAt
  };
}

export async function getLockedChats(): Promise<LockedChat[]> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.lockedChats);
  const rawValue = result[STORAGE_KEYS.lockedChats];

  if (!Array.isArray(rawValue)) {
    return [];
  }

  return rawValue.flatMap((entry) => {
    const lockedChat = parseLockedChat(entry);
    return lockedChat ? [lockedChat] : [];
  });
}

async function persistLockedChats(lockedChats: LockedChat[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.lockedChats]: lockedChats });
}

async function updateLockedChats<T>(
  updater: (lockedChats: LockedChat[]) => Promise<{ lockedChats: LockedChat[]; result: T }> | { lockedChats: LockedChat[]; result: T }
): Promise<T> {
  const pendingUpdate = lockedChatsWriteQueue.then(async () => {
    const currentLockedChats = await getLockedChats();
    const updateResult = await updater(currentLockedChats);
    await persistLockedChats(updateResult.lockedChats);
    return updateResult.result;
  });

  lockedChatsWriteQueue = pendingUpdate.then(
    () => undefined,
    () => undefined
  );

  return pendingUpdate;
}

export async function saveLockedChats(lockedChats: LockedChat[]): Promise<void> {
  await updateLockedChats(() => ({
    lockedChats,
    result: undefined
  }));
}

export async function getVaultSettings(): Promise<VaultSettings> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.vaultSettings);
  const rawValue = result[STORAGE_KEYS.vaultSettings];
  return parseVaultSettings(rawValue);
}

export async function saveVaultSettings(settings: VaultSettings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.vaultSettings]: settings });
}

export async function getVaultSession(): Promise<VaultSession> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.vaultSession);
  const rawValue = result[STORAGE_KEYS.vaultSession];
  return parseVaultSession(rawValue);
}

export async function saveVaultSession(session: VaultSession): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.vaultSession]: session });
}

export async function getVaultState(): Promise<VaultState> {
  const [lockedChats, settings, session] = await Promise.all([
    getLockedChats(),
    getVaultSettings(),
    getVaultSession()
  ]);

  return {
    lockedChats,
    settings,
    session
  };
}

export async function lockSession(): Promise<void> {
  await saveVaultSession({
    isUnlocked: false,
    unlockedAt: null,
    lastActivityAt: new Date().toISOString()
  });
}

export async function markSessionUnlocked(): Promise<void> {
  const now = new Date().toISOString();

  await saveVaultSession({
    isUnlocked: true,
    unlockedAt: now,
    lastActivityAt: now
  });
}

export async function isChatLocked(platform: Platform, chatId: string): Promise<boolean> {
  const lockedChats = await getLockedChats();
  return lockedChats.some((item) => item.platform === platform && item.chatId === chatId);
}

export async function getLockedChat(platform: Platform, chatId: string): Promise<LockedChat | null> {
  const lockedChats = await getLockedChats();
  return lockedChats.find((item) => item.platform === platform && item.chatId === chatId) ?? null;
}

export async function addLockedChat(lockedChat: LockedChat): Promise<LockedChat> {
  return updateLockedChats((lockedChats) => {
    const alreadyExists = lockedChats.some(
      (item) => item.platform === lockedChat.platform && item.chatId === lockedChat.chatId
    );

    if (alreadyExists) {
      throw new Error("This chat is already locked.");
    }

    return {
      lockedChats: [...lockedChats, lockedChat],
      result: lockedChat
    };
  });
}

export async function removeLockedChat(platform: Platform, chatId: string): Promise<boolean> {
  return updateLockedChats((lockedChats) => {
    const filteredChats = lockedChats.filter(
      (item) => !(item.platform === platform && item.chatId === chatId)
    );

    return {
      lockedChats: filteredChats,
      result: filteredChats.length !== lockedChats.length
    };
  });
}

export async function upsertLockedChat(context: ChatContext): Promise<LockedChat> {
  if (!context.platform || !context.chatId) {
    throw new Error("A supported platform and chat ID are required.");
  }

  const { platform, chatId, chatUrl, title } = context;
  const now = new Date().toISOString();

  return updateLockedChats((lockedChats) => {
    const existing = lockedChats.find(
      (item) => item.platform === platform && item.chatId === chatId
    );

    if (existing) {
      const updatedChat: LockedChat = {
        ...existing,
        chatUrl,
        title,
        updatedAt: now
      };

      return {
        lockedChats: lockedChats.map((item) =>
          item.platform === platform && item.chatId === chatId ? updatedChat : item
        ),
        result: updatedChat
      };
    }

    const lockedChat: LockedChat = {
      platform,
      chatId,
      chatUrl,
      title,
      createdAt: now,
      updatedAt: now
    };

    return {
      lockedChats: [...lockedChats, lockedChat],
      result: lockedChat
    };
  });
}

export async function getPopupStatus(context: ChatContext): Promise<PopupStatus> {
  const [settings, session] = await Promise.all([getVaultSettings(), getVaultSession()]);
  const isLocked =
    context.platform !== null &&
    context.chatId !== null &&
    (await isChatLocked(context.platform, context.chatId));

  return {
    platform: context.platform,
    chatId: context.chatId,
    isLocked,
    isSessionUnlocked: session.isUnlocked,
    passwordConfigured: Boolean(settings.passwordHash && settings.salt)
  };
}

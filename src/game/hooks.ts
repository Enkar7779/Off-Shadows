export interface RewardedAdResult {
  rewarded: boolean;
}

export interface NativeHooksBridge {
  showRewardedAd: (placement: string) => Promise<RewardedAdResult>;
}

declare global {
  interface Window {
    NativeHooks?: NativeHooksBridge;
  }
}

export function ensureNativeHooks(): NativeHooksBridge {
  if (typeof window !== 'undefined') {
    if (!window.NativeHooks) {
      window.NativeHooks = {
        showRewardedAd: (_placement: string) => Promise.resolve({ rewarded: false }),
      };
    } else if (typeof window.NativeHooks.showRewardedAd !== 'function') {
      window.NativeHooks.showRewardedAd = (_placement: string) =>
        Promise.resolve({ rewarded: false });
    }
    return window.NativeHooks;
  }

  return {
    showRewardedAd: (_placement: string) => Promise.resolve({ rewarded: false }),
  };
}

export async function requestRewardedAd(placement: string): Promise<RewardedAdResult> {
  const hooks = ensureNativeHooks();
  try {
    const result = await hooks.showRewardedAd(placement);
    return { rewarded: Boolean(result && result.rewarded) };
  } catch {
    return { rewarded: false };
  }
}

// Guarantee window.NativeHooks stub exists immediately on module load
ensureNativeHooks();

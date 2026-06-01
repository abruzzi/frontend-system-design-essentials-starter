import type { ReactNode } from "react";
import { useEffect, useMemo } from "react";
import { StatsigProvider, useClientAsyncInit } from "@statsig/react-bindings";

const STORAGE_KEY = "statsig_anon_user_id";

function getOrCreateAnonymousUserID(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;

    const newId =
      globalThis.crypto?.randomUUID?.() ??
      `anon_${Math.random().toString(36).slice(2)}_${Date.now()}`;

    localStorage.setItem(STORAGE_KEY, newId);
    return newId;
  } catch {
    return `anon_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  }
}

export function StatsigClientProvider(props: { children: ReactNode }) {
  const sdkKey = import.meta.env.VITE_STATSIG_CLIENT_KEY;

  if (!sdkKey) {
    return props.children;
  }

  return (
    <StatsigClientProviderWithKey sdkKey={sdkKey}>
      {props.children}
    </StatsigClientProviderWithKey>
  );
}

function StatsigClientProviderWithKey(props: {
  sdkKey: string;
  children: ReactNode;
}) {
  const userID = useMemo(() => getOrCreateAnonymousUserID(), []);
  const user = useMemo(() => ({ userID }), [userID]);

  useEffect(() => {
    (window as Window & { __STATSIG_USER_ID__?: string }).__STATSIG_USER_ID__ =
      userID;
  }, [userID]);

  const { client } = useClientAsyncInit(props.sdkKey, user);

  return (
    <StatsigProvider client={client} loadingComponent={null}>
      {props.children}
    </StatsigProvider>
  );
}

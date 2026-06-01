/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
  readonly VITE_SENTRY_TRACES_SAMPLE_RATE?: string;
  readonly VITE_STATSIG_CLIENT_KEY?: string;
  readonly VITE_ASSIGNEE_FILTER_STORAGE_VERSION?: "1" | "2";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GITHUB_REPO: string
  readonly VITE_GITHUB_TOKEN: string
  readonly VITE_DEVIN_API_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// Type definitions for process.env (defined via Vite's define option)
declare namespace NodeJS {
  interface ProcessEnv {
    GITHUB_REPO?: string
    GITHUB_TOKEN?: string
    DEVIN_API_KEY?: string
  }
}

declare const process: {
  env: NodeJS.ProcessEnv
}


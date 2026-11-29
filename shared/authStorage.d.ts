// Types voor shared/authStorage.js (gebruikt door de TypeScript-apps)
export declare const cookieStorage: {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
export declare const AUTH_OPTIONS: {
  auth: {
    storage: typeof cookieStorage
    storageKey: string
    persistSession: boolean
    autoRefreshToken: boolean
    detectSessionInUrl: boolean
    flowType: 'implicit'
  }
}
export declare function homeUrl(): string
export declare function isSafeNext(url: string): boolean

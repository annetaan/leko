import 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    forcedColors: (on: boolean) => Promise<boolean>
  }
}

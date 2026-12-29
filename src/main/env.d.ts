/// <reference types="electron-vite/node" />

interface ImportMetaEnv {
  readonly VITE_REMOTE_CONFIG_URL?: string
  readonly VITE_LAUNCHER_REPO?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module 'discord-rpc' {
  export interface ClientOptions {
    transport: 'ipc' | 'websocket'
  }
  export class Client {
    constructor(options: ClientOptions)
    on(event: string, listener: (...args: unknown[]) => void): this
    login(options: { clientId: string }): Promise<this>
    setActivity(activity: Record<string, unknown>): Promise<unknown>
    destroy(): Promise<void>
  }
  const rpc: { Client: typeof Client }
  export default rpc
}

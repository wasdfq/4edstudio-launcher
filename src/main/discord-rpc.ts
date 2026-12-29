import type { DiscordRpcConfig } from '../shared/types'

interface RpcClientLike {
  on: (event: string, listener: (...args: unknown[]) => void) => void
  setActivity: (activity: Record<string, unknown>) => Promise<unknown>
  login: (options: { clientId: string }) => Promise<unknown>
  destroy: () => Promise<void>
}

export class DiscordRpcManager {
  private client: RpcClientLike | null = null
  private activeClientId = ''
  private startedAt = new Date()
  private ready = false
  private generation = 0
  private pendingActivity: { details: string; state: string } | null = null

  async init(cfg: DiscordRpcConfig): Promise<void> {
    if (!cfg.enabled || !cfg.clientId.trim()) {
      await this.destroy()
      return
    }

    const clientId = cfg.clientId.trim()
    if (this.client && this.activeClientId === clientId) {
      await this.setActivity(cfg.details, cfg.state)
      return
    }

    await this.destroy()
    const myGen = ++this.generation
    this.activeClientId = clientId
    this.pendingActivity = { details: cfg.details, state: cfg.state }

    try {
      const rpcModule = await import('discord-rpc')
      if (this.generation !== myGen) return
      const ClientCtor = rpcModule.default?.Client ?? rpcModule.Client
      if (!ClientCtor) return

      const client = new ClientCtor({ transport: 'ipc' }) as unknown as RpcClientLike
      this.client = client

      client.on('error', () => {
        // Prevent unhandled EventEmitter error crashes when Discord closes
      })
      client.on('ready', () => {
        if (this.generation !== myGen) return
        this.ready = true
        if (this.pendingActivity) {
          void this.setActivity(this.pendingActivity.details, this.pendingActivity.state)
        }
      })

      await client.login({ clientId })
      if (this.generation !== myGen) {
        await client.destroy().catch(() => undefined)
      }
    } catch {
      // Fail silently if Discord desktop app is not running
      if (this.generation === myGen) {
        this.ready = false
        this.client = null
      }
    }
  }

  async setActivity(details: string, state: string): Promise<void> {
    this.pendingActivity = { details, state }
    if (!this.client || !this.ready) return
    try {
      await this.client.setActivity({
        details: details || 'Project 4Edstudio',
        state: state || 'Roleplay Server',
        startTimestamp: this.startedAt,
        instance: false
      })
    } catch {
      // Silent ignore
    }
  }

  async destroy(): Promise<void> {
    this.generation += 1
    this.ready = false
    this.activeClientId = ''
    const existing = this.client
    this.client = null
    if (!existing) return
    try {
      await existing.destroy()
    } catch {
      // Silent ignore
    }
  }
}

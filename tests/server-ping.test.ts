import net from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { pingMinecraftServer } from '../src/main/server-ping'

let mockServer: net.Server | null = null

afterEach(async () => {
  if (mockServer) {
    await new Promise<void>((r) => mockServer!.close(() => r()))
    mockServer = null
  }
})

function writeVarInt(value: number): Buffer {
  const bytes: number[] = []
  let v = value >>> 0
  do {
    let temp = v & 0x7f
    v >>>= 7
    if (v !== 0) temp |= 0x80
    bytes.push(temp)
  } while (v !== 0)
  return Buffer.from(bytes)
}

describe('server-ping', () => {
  it('reads online status, player counts, and MOTD from Minecraft SLP server', async () => {
    const payloadJson = JSON.stringify({
      version: { name: 'Fabric 1.20.1', protocol: 763 },
      players: {
        max: 100,
        online: 24,
        sample: [
          { name: 'NatsuRP', id: '00000000-0000-0000-0000-000000000001' },
          { name: 'Mina', id: '00000000-0000-0000-0000-000000000002' }
        ]
      },
      description: { text: '§dProject 4Edstudio ', extra: [{ text: 'Season 1' }] }
    })

    mockServer = net.createServer((socket) => {
      socket.once('data', () => {
        const strBuf = Buffer.from(payloadJson, 'utf8')
        const body = Buffer.concat([writeVarInt(0x00), writeVarInt(strBuf.length), strBuf])
        const packet = Buffer.concat([writeVarInt(body.length), body])
        socket.write(packet)
      })
    })

    await new Promise<void>((r) => mockServer!.listen(0, '127.0.0.1', r))
    const addr = mockServer.address() as net.AddressInfo

    const status = await pingMinecraftServer('127.0.0.1', addr.port, 3000)
    expect(status.online).toBe(true)
    expect(status.playersOnline).toBe(24)
    expect(status.playersMax).toBe(100)
    expect(status.versionName).toBe('Fabric 1.20.1')
    expect(status.motd).toBe('Project 4Edstudio Season 1')
    expect(status.playersSample).toHaveLength(2)
    expect(status.playersSample[0].name).toBe('NatsuRP')
    expect(typeof status.latencyMs).toBe('number')
  })

  it('returns offline cleanly when server refuses connection', async () => {
    const status = await pingMinecraftServer('127.0.0.1', 59999, 1000)
    expect(status.online).toBe(false)
    expect(status.latencyMs).toBeNull()
  })
})

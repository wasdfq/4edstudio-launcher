import dns from 'node:dns/promises'
import net from 'node:net'
import type { ServerStatus } from '../shared/types'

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

function readVarInt(buf: Buffer, offset: number): { value: number; bytesRead: number } | null {
  let numRead = 0
  let result = 0
  let read: number
  do {
    if (offset + numRead >= buf.length) return null
    read = buf[offset + numRead]
    result |= (read & 0x7f) << (7 * numRead)
    numRead += 1
    if (numRead > 5) throw new Error('VarInt too big')
  } while ((read & 0x80) !== 0)
  return { value: result, bytesRead: numRead }
}

function writeString(str: string): Buffer {
  const strBuf = Buffer.from(str, 'utf8')
  return Buffer.concat([writeVarInt(strBuf.length), strBuf])
}

function buildPacket(packetId: number, payload: Buffer): Buffer {
  const idBuf = writeVarInt(packetId)
  const body = Buffer.concat([idBuf, payload])
  return Buffer.concat([writeVarInt(body.length), body])
}

function extractMotd(description: unknown): string {
  if (typeof description === 'string') {
    return description.replace(/§[0-9a-fk-or]/gi, '').trim()
  }
  if (description && typeof description === 'object') {
    const obj = description as { text?: string; extra?: unknown[] }
    let text = typeof obj.text === 'string' ? obj.text : ''
    if (Array.isArray(obj.extra)) {
      text += obj.extra.map(extractMotd).join('')
    }
    return text.replace(/§[0-9a-fk-or]/gi, '').trim()
  }
  return ''
}

async function resolveSrvIfDefault(host: string, port: number): Promise<{ host: string; port: number }> {
  if (port !== 25565 || net.isIP(host) !== 0) {
    return { host, port }
  }
  try {
    const records = await dns.resolveSrv(`_minecraft._tcp.${host}`)
    if (records.length > 0) {
      records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)
      return { host: records[0].name, port: records[0].port }
    }
  } catch {
    // No SRV record — use original host/port
  }
  return { host, port }
}

const MAX_PING_BUFFER_BYTES = 256 * 1024

export async function pingMinecraftServer(
  rawHost: string,
  rawPort = 25565,
  timeoutMs = 5000
): Promise<ServerStatus> {
  const offlineBase: ServerStatus = {
    online: false,
    latencyMs: null,
    playersOnline: 0,
    playersMax: 0,
    motd: '',
    versionName: '',
    playersSample: []
  }

  if (!rawHost.trim()) {
    return { ...offlineBase, error: 'Missing server host' }
  }
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    return { ...offlineBase, error: `Invalid port: ${rawPort}` }
  }

  const target = await Promise.race([
    resolveSrvIfDefault(rawHost.trim(), rawPort),
    new Promise<{ host: string; port: number }>((resolve) =>
      setTimeout(() => resolve({ host: rawHost.trim(), port: rawPort }), Math.min(timeoutMs, 2000))
    )
  ])
  const startedAt = Date.now()

  return new Promise<ServerStatus>((resolve) => {
    let settled = false
    let buffer = Buffer.alloc(0)
    const socket = net.createConnection({ host: target.host, port: target.port })

    const finish = (result: ServerStatus) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(result)
    }

    socket.setTimeout(timeoutMs)

    socket.on('timeout', () => {
      finish({ ...offlineBase, error: 'Connection timed out' })
    })

    socket.on('error', (err) => {
      finish({ ...offlineBase, error: err.message })
    })

    socket.on('connect', () => {
      try {
        const portBuf = Buffer.allocUnsafe(2)
        portBuf.writeUInt16BE(target.port, 0)

        // Handshake packet (ID 0x00, protocol 763 / 1.20.1, next state 1 = status)
        const handshakePayload = Buffer.concat([
          writeVarInt(763),
          writeString(target.host),
          portBuf,
          writeVarInt(1)
        ])
        const handshake = buildPacket(0x00, handshakePayload)
        const statusRequest = buildPacket(0x00, Buffer.alloc(0))
        socket.write(Buffer.concat([handshake, statusRequest]))
      } catch (err) {
        finish({ ...offlineBase, error: (err as Error).message })
      }
    })

    socket.on('data', (chunk: Buffer) => {
      if (buffer.length + chunk.length > MAX_PING_BUFFER_BYTES) {
        finish({ ...offlineBase, error: 'Server response exceeded max allowed size' })
        return
      }
      buffer = Buffer.concat([buffer, chunk])
      try {
        const lenInfo = readVarInt(buffer, 0)
        if (!lenInfo) return
        const totalNeeded = lenInfo.bytesRead + lenInfo.value
        if (buffer.length < totalNeeded) return

        let offset = lenInfo.bytesRead
        const idInfo = readVarInt(buffer, offset)
        if (!idInfo) return
        offset += idInfo.bytesRead
        if (idInfo.value !== 0x00) {
          finish({ ...offlineBase, error: `Unexpected packet id ${idInfo.value}` })
          return
        }

        const strLenInfo = readVarInt(buffer, offset)
        if (!strLenInfo) return
        offset += strLenInfo.bytesRead
        if (buffer.length < offset + strLenInfo.value) return

        const jsonText = buffer.subarray(offset, offset + strLenInfo.value).toString('utf8')
        const data = JSON.parse(jsonText) as {
          players?: {
            online?: number
            max?: number
            sample?: Array<{ name?: unknown; id?: unknown }>
          }
          description?: unknown
          version?: { name?: string }
        }

        const playersSample = Array.isArray(data.players?.sample)
          ? data.players.sample
              .filter(
                (p): p is { name: string; id?: unknown } =>
                  Boolean(p) && typeof p.name === 'string' && p.name.trim().length > 0
              )
              .slice(0, 8)
              .map((p) => ({
                name: p.name.trim(),
                id: typeof p.id === 'string' ? p.id.trim() : ''
              }))
          : []

        finish({
          online: true,
          latencyMs: Date.now() - startedAt,
          playersOnline: typeof data.players?.online === 'number' ? data.players.online : 0,
          playersMax: typeof data.players?.max === 'number' ? data.players.max : 0,
          motd: extractMotd(data.description),
          versionName: typeof data.version?.name === 'string' ? data.version.name : '',
          playersSample
        })
      } catch (err) {
        finish({ ...offlineBase, error: (err as Error).message })
      }
    })
  })
}

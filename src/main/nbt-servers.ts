import fs from 'node:fs/promises'
import path from 'node:path'

// Minecraft uncompressed Big-Endian NBT tag IDs
const TAG_END = 0
const TAG_BYTE = 1
const TAG_SHORT = 2
const TAG_INT = 3
const TAG_LONG = 4
const TAG_FLOAT = 5
const TAG_DOUBLE = 6
const TAG_BYTE_ARRAY = 7
const TAG_STRING = 8
const TAG_LIST = 9
const TAG_COMPOUND = 10
const TAG_INT_ARRAY = 11
const TAG_LONG_ARRAY = 12

export type NbtTagValue =
  | { type: typeof TAG_BYTE; value: number }
  | { type: typeof TAG_SHORT; value: number }
  | { type: typeof TAG_INT; value: number }
  | { type: typeof TAG_LONG; value: bigint }
  | { type: typeof TAG_FLOAT; value: number }
  | { type: typeof TAG_DOUBLE; value: number }
  | { type: typeof TAG_BYTE_ARRAY; value: Buffer }
  | { type: typeof TAG_STRING; value: string }
  | { type: typeof TAG_LIST; elementType: number; value: NbtTagValue[] }
  | { type: typeof TAG_COMPOUND; value: Map<string, NbtTagValue> }
  | { type: typeof TAG_INT_ARRAY; value: Int32Array }
  | { type: typeof TAG_LONG_ARRAY; value: BigInt64Array }

export interface ServerEntry {
  name: string
  ip: string
  icon?: string
  acceptTextures?: number
  hidden?: number
  extraTags?: Record<string, NbtTagValue>
}

class BufferReader {
  offset = 0
  constructor(private readonly buf: Buffer) {}

  private ensure(bytes: number): void {
    if (this.offset + bytes > this.buf.length) {
      throw new Error(`Unexpected end of NBT buffer at offset ${this.offset}`)
    }
  }

  readUInt8(): number {
    this.ensure(1)
    const v = this.buf.readUInt8(this.offset)
    this.offset += 1
    return v
  }

  readInt8(): number {
    this.ensure(1)
    const v = this.buf.readInt8(this.offset)
    this.offset += 1
    return v
  }

  readInt16BE(): number {
    this.ensure(2)
    const v = this.buf.readInt16BE(this.offset)
    this.offset += 2
    return v
  }

  readUInt16BE(): number {
    this.ensure(2)
    const v = this.buf.readUInt16BE(this.offset)
    this.offset += 2
    return v
  }

  readInt32BE(): number {
    this.ensure(4)
    const v = this.buf.readInt32BE(this.offset)
    this.offset += 4
    return v
  }

  readBigInt64BE(): bigint {
    this.ensure(8)
    const v = this.buf.readBigInt64BE(this.offset)
    this.offset += 8
    return v
  }

  readFloatBE(): number {
    this.ensure(4)
    const v = this.buf.readFloatBE(this.offset)
    this.offset += 4
    return v
  }

  readDoubleBE(): number {
    this.ensure(8)
    const v = this.buf.readDoubleBE(this.offset)
    this.offset += 8
    return v
  }

  readBytes(len: number): Buffer {
    if (len < 0) throw new Error(`Invalid negative NBT length: ${len}`)
    this.ensure(len)
    const slice = Buffer.from(this.buf.subarray(this.offset, this.offset + len))
    this.offset += len
    return slice
  }

  readString(): string {
    const len = this.readUInt16BE()
    return this.readBytes(len).toString('utf8')
  }

  readPayload(type: number): NbtTagValue {
    switch (type) {
      case TAG_BYTE:
        return { type: TAG_BYTE, value: this.readInt8() }
      case TAG_SHORT:
        return { type: TAG_SHORT, value: this.readInt16BE() }
      case TAG_INT:
        return { type: TAG_INT, value: this.readInt32BE() }
      case TAG_LONG:
        return { type: TAG_LONG, value: this.readBigInt64BE() }
      case TAG_FLOAT:
        return { type: TAG_FLOAT, value: this.readFloatBE() }
      case TAG_DOUBLE:
        return { type: TAG_DOUBLE, value: this.readDoubleBE() }
      case TAG_BYTE_ARRAY: {
        const len = this.readInt32BE()
        return { type: TAG_BYTE_ARRAY, value: this.readBytes(len) }
      }
      case TAG_STRING:
        return { type: TAG_STRING, value: this.readString() }
      case TAG_LIST: {
        const elementType = this.readUInt8()
        const len = this.readInt32BE()
        if (len < 0) throw new Error(`Invalid negative NBT list length: ${len}`)
        const value: NbtTagValue[] = []
        for (let i = 0; i < len; i += 1) {
          value.push(this.readPayload(elementType))
        }
        return { type: TAG_LIST, elementType, value }
      }
      case TAG_COMPOUND: {
        const map = new Map<string, NbtTagValue>()
        while (true) {
          const entryType = this.readUInt8()
          if (entryType === TAG_END) break
          const name = this.readString()
          map.set(name, this.readPayload(entryType))
        }
        return { type: TAG_COMPOUND, value: map }
      }
      case TAG_INT_ARRAY: {
        const len = this.readInt32BE()
        if (len < 0) throw new Error(`Invalid negative NBT int array length: ${len}`)
        this.ensure(len * 4)
        const arr = new Int32Array(len)
        for (let i = 0; i < len; i += 1) arr[i] = this.readInt32BE()
        return { type: TAG_INT_ARRAY, value: arr }
      }
      case TAG_LONG_ARRAY: {
        const len = this.readInt32BE()
        if (len < 0) throw new Error(`Invalid negative NBT long array length: ${len}`)
        this.ensure(len * 8)
        const arr = new BigInt64Array(len)
        for (let i = 0; i < len; i += 1) arr[i] = this.readBigInt64BE()
        return { type: TAG_LONG_ARRAY, value: arr }
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${type}`)
    }
  }
}

class BufferWriter {
  private chunks: Buffer[] = []

  writeUInt8(v: number): void {
    const b = Buffer.allocUnsafe(1)
    b.writeUInt8(v, 0)
    this.chunks.push(b)
  }

  writeInt8(v: number): void {
    const b = Buffer.allocUnsafe(1)
    b.writeInt8(v, 0)
    this.chunks.push(b)
  }

  writeInt16BE(v: number): void {
    const b = Buffer.allocUnsafe(2)
    b.writeInt16BE(v, 0)
    this.chunks.push(b)
  }

  writeUInt16BE(v: number): void {
    const b = Buffer.allocUnsafe(2)
    b.writeUInt16BE(v, 0)
    this.chunks.push(b)
  }

  writeInt32BE(v: number): void {
    const b = Buffer.allocUnsafe(4)
    b.writeInt32BE(v, 0)
    this.chunks.push(b)
  }

  writeBigInt64BE(v: bigint): void {
    const b = Buffer.allocUnsafe(8)
    b.writeBigInt64BE(v, 0)
    this.chunks.push(b)
  }

  writeFloatBE(v: number): void {
    const b = Buffer.allocUnsafe(4)
    b.writeFloatBE(v, 0)
    this.chunks.push(b)
  }

  writeDoubleBE(v: number): void {
    const b = Buffer.allocUnsafe(8)
    b.writeDoubleBE(v, 0)
    this.chunks.push(b)
  }

  writeString(str: string): void {
    const bytes = Buffer.from(str, 'utf8')
    this.writeUInt16BE(bytes.length)
    this.chunks.push(bytes)
  }

  writePayload(tag: NbtTagValue): void {
    switch (tag.type) {
      case TAG_BYTE:
        this.writeInt8(tag.value)
        break
      case TAG_SHORT:
        this.writeInt16BE(tag.value)
        break
      case TAG_INT:
        this.writeInt32BE(tag.value)
        break
      case TAG_LONG:
        this.writeBigInt64BE(tag.value)
        break
      case TAG_FLOAT:
        this.writeFloatBE(tag.value)
        break
      case TAG_DOUBLE:
        this.writeDoubleBE(tag.value)
        break
      case TAG_BYTE_ARRAY:
        this.writeInt32BE(tag.value.length)
        this.chunks.push(tag.value)
        break
      case TAG_STRING:
        this.writeString(tag.value)
        break
      case TAG_LIST:
        this.writeUInt8(tag.elementType)
        this.writeInt32BE(tag.value.length)
        for (const item of tag.value) {
          this.writePayload(item)
        }
        break
      case TAG_COMPOUND:
        for (const [name, child] of tag.value.entries()) {
          this.writeUInt8(child.type)
          this.writeString(name)
          this.writePayload(child)
        }
        this.writeUInt8(TAG_END)
        break
      case TAG_INT_ARRAY:
        this.writeInt32BE(tag.value.length)
        for (let i = 0; i < tag.value.length; i += 1) {
          this.writeInt32BE(tag.value[i])
        }
        break
      case TAG_LONG_ARRAY:
        this.writeInt32BE(tag.value.length)
        for (let i = 0; i < tag.value.length; i += 1) {
          this.writeBigInt64BE(tag.value[i])
        }
        break
    }
  }

  toBuffer(): Buffer {
    return Buffer.concat(this.chunks)
  }
}

function parseRootCompound(buf: Buffer): Map<string, NbtTagValue> {
  const reader = new BufferReader(buf)
  const rootType = reader.readUInt8()
  if (rootType !== TAG_COMPOUND) {
    throw new Error(`Expected root TAG_COMPOUND (10), got ${rootType}`)
  }
  reader.readString() // root name (typically empty string)
  const payload = reader.readPayload(TAG_COMPOUND)
  if (payload.type !== TAG_COMPOUND) {
    throw new Error('Failed to parse root compound')
  }
  return payload.value
}

function compoundToServerEntry(map: Map<string, NbtTagValue>): ServerEntry {
  const nameTag = map.get('name')
  const ipTag = map.get('ip')
  const iconTag = map.get('icon')
  const acceptTag = map.get('acceptTextures')
  const hiddenTag = map.get('hidden')

  const extraTags: Record<string, NbtTagValue> = {}
  for (const [key, val] of map.entries()) {
    if (key !== 'name' && key !== 'ip' && key !== 'icon' && key !== 'acceptTextures' && key !== 'hidden') {
      extraTags[key] = val
    }
  }

  return {
    name: nameTag?.type === TAG_STRING ? nameTag.value : 'Minecraft Server',
    ip: ipTag?.type === TAG_STRING ? ipTag.value : '',
    icon: iconTag?.type === TAG_STRING ? iconTag.value : undefined,
    acceptTextures: acceptTag?.type === TAG_BYTE ? acceptTag.value : undefined,
    hidden: hiddenTag?.type === TAG_BYTE ? hiddenTag.value : undefined,
    extraTags: Object.keys(extraTags).length > 0 ? extraTags : undefined
  }
}

function serverEntryToCompound(entry: ServerEntry): NbtTagValue {
  const map = new Map<string, NbtTagValue>()
  map.set('name', { type: TAG_STRING, value: entry.name })
  map.set('ip', { type: TAG_STRING, value: entry.ip })
  if (entry.icon !== undefined) {
    map.set('icon', { type: TAG_STRING, value: entry.icon })
  }
  if (entry.acceptTextures !== undefined) {
    map.set('acceptTextures', { type: TAG_BYTE, value: entry.acceptTextures })
  }
  if (entry.hidden !== undefined) {
    map.set('hidden', { type: TAG_BYTE, value: entry.hidden })
  }
  if (entry.extraTags) {
    for (const [k, v] of Object.entries(entry.extraTags)) {
      map.set(k, v)
    }
  }
  return { type: TAG_COMPOUND, value: map }
}

export function encodeServersDat(entries: ServerEntry[], rootExtraTags?: Map<string, NbtTagValue>): Buffer {
  const rootMap = new Map<string, NbtTagValue>()
  if (rootExtraTags) {
    for (const [k, v] of rootExtraTags.entries()) {
      if (k !== 'servers') rootMap.set(k, v)
    }
  }
  rootMap.set('servers', {
    type: TAG_LIST,
    elementType: TAG_COMPOUND,
    value: entries.map(serverEntryToCompound)
  })

  const writer = new BufferWriter()
  writer.writeUInt8(TAG_COMPOUND)
  writer.writeString('')
  writer.writePayload({ type: TAG_COMPOUND, value: rootMap })
  return writer.toBuffer()
}

export async function readServersDat(filePath: string): Promise<ServerEntry[]> {
  let buf: Buffer
  try {
    buf = await fs.readFile(filePath)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw err
  }

  const root = parseRootCompound(buf)
  const serversTag = root.get('servers')
  if (!serversTag || serversTag.type !== TAG_LIST) {
    return []
  }

  return serversTag.value
    .filter((item): item is Extract<NbtTagValue, { type: typeof TAG_COMPOUND }> => item.type === TAG_COMPOUND)
    .map((item) => compoundToServerEntry(item.value))
}

export function formatServerAddress(host: string, port: number): string {
  const cleanHost = host.trim()
  return port === 25565 ? cleanHost : `${cleanHost}:${port}`
}

export async function upsertPinnedServer(
  filePath: string,
  server: { name: string; host: string; port: number }
): Promise<void> {
  const dir = path.dirname(filePath)
  await fs.mkdir(dir, { recursive: true })

  let existing: ServerEntry[] = []
  let rootExtra: Map<string, NbtTagValue> | undefined

  try {
    const raw = await fs.readFile(filePath)
    try {
      const root = parseRootCompound(raw)
      rootExtra = new Map(root)
      const serversTag = root.get('servers')
      if (serversTag?.type === TAG_LIST) {
        existing = serversTag.value
          .filter(
            (item): item is Extract<NbtTagValue, { type: typeof TAG_COMPOUND }> =>
              item.type === TAG_COMPOUND
          )
          .map((item) => compoundToServerEntry(item.value))
      }
    } catch {
      // Corrupt servers.dat — back up before rebuilding cleanly
      await fs.copyFile(filePath, `${filePath}.corrupt.bak`)
      existing = []
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err
    }
  }

  const targetIp = formatServerAddress(server.host, server.port)
  const matchIdx = existing.findIndex(
    (entry) =>
      entry.ip.toLowerCase() === targetIp.toLowerCase() || entry.name === server.name
  )

  let pinned: ServerEntry
  if (matchIdx >= 0) {
    const prev = existing[matchIdx]
    pinned = {
      ...prev,
      name: server.name,
      ip: targetIp,
      acceptTextures: prev.acceptTextures ?? 1
    }
    existing.splice(matchIdx, 1)
  } else {
    pinned = {
      name: server.name,
      ip: targetIp,
      acceptTextures: 1
    }
  }

  const nextEntries = [pinned, ...existing]
  const outBuf = encodeServersDat(nextEntries, rootExtra)
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  await fs.writeFile(tmpPath, outBuf)
  await fs.rename(tmpPath, filePath)
}

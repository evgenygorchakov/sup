import { Buffer, isUtf8 } from 'node:buffer'
import { open, stat } from 'node:fs/promises'
import { basename, isAbsolute } from 'node:path'
import { QUOTED_IMAGE_PATH_PATTERN } from '../images/load.ts'
import { isSensitiveFileName, resolveInsideWorkingDirectory } from '../tools/list/shared.ts'

const MAX_ATTACHMENT_BYTES = 200_000

// Quoting a path lets it contain whitespace or trailing punctuation.
const FILE_MENTION = /(?<!\S)@(?:"([^"\r\n]+)"|([^\s"]+))/u

// Consume a quoted image path as one token, including any @ inside its name.
const TOKENS = new RegExp(`${QUOTED_IMAGE_PATH_PATTERN.source}|${FILE_MENTION.source}`, 'giu')

async function readLimited(path: string, remaining: number): Promise<Buffer> {
  const bytes = Buffer.alloc(remaining + 1)
  const file = await open(path, 'r')
  try {
    let length = 0
    while (length < bytes.length) {
      const { bytesRead } = await file.read(bytes, length, bytes.length - length)
      if (bytesRead === 0) {
        break
      }
      length += bytesRead
    }
    return bytes.subarray(0, length)
  }
  finally {
    await file.close()
  }
}

export async function readMentionedFiles(input: string): Promise<string[]> {
  const files = new Map<string, string>()
  let remaining = MAX_ATTACHMENT_BYTES

  for (const match of input.matchAll(TOKENS)) {
    const path = match[1] ?? match[2]?.replace(/[.,;:!?)]+$/u, '')
    if (!path) {
      continue
    }
    const resolved = await resolveInsideWorkingDirectory(path)
    if (!resolved.ok) {
      throw new Error(resolved.error)
    }
    if (isSensitiveFileName(basename(path)) || isSensitiveFileName(basename(resolved.absolute))) {
      throw new Error(`Cannot attach sensitive file "${path}".`)
    }

    if (files.has(resolved.absolute)) {
      continue
    }

    const explicit = match[1] !== undefined || isAbsolute(path) || /^\.{1,2}[\\/]/u.test(path)
    const info = await stat(resolved.absolute).catch((error: NodeJS.ErrnoException) => {
      if (!explicit && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
        return null
      }
      throw new Error(`Cannot attach "${path}": ${error.message}`)
    })
    if (!info) {
      continue
    }
    if (!info.isFile()) {
      throw new Error(`Cannot attach "${path}": select a file.`)
    }
    const sizeError = `Text attachments exceed ${MAX_ATTACHMENT_BYTES} bytes. Ask the agent to read "${path}" with read_file instead.`
    if (info.size > remaining) {
      throw new Error(sizeError)
    }
    const bytes = await readLimited(resolved.absolute, remaining)
    if (bytes.length > remaining) {
      throw new Error(sizeError)
    }
    if (bytes.includes(0) || !isUtf8(bytes)) {
      throw new Error(`Cannot attach "${path}" as UTF-8 text. For images, enter the path without @.`)
    }
    remaining -= bytes.length
    files.set(resolved.absolute, `Attached file ${JSON.stringify(path)}:\n${bytes.toString('utf8')}`)
  }

  return [...files.values()]
}

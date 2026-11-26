import { readdir, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { IGNORED_DIRECTORY_NAMES, isSensitiveFileName, resolveInsideWorkingDirectory } from '../../tools/list/shared.ts'

// Readline passes the part of the prompt before the cursor.
export async function completeFileMention(line: string): Promise<[string[], string]> {
  const match = /(?<!\S)@(?:"([^"\r\n]*)|([^\s"]*))$/u.exec(line)
  if (!match) {
    return [[], line]
  }
  const partial = match[1] ?? match[2]!
  const split = partial.lastIndexOf('/') + 1
  const directory = partial.slice(0, split)
  const prefix = partial.slice(split)
  const resolved = await resolveInsideWorkingDirectory(directory || '.')
  if (!resolved.ok) {
    return [[], match[0]]
  }

  const entries = await readdir(resolved.absolute, { withFileTypes: true }).catch(() => [])
  const choices: string[] = []
  for (const entry of entries) {
    if (!entry.name.startsWith(prefix) || /["\p{Cc}]/u.test(entry.name)) {
      continue
    }
    const path = directory + entry.name
    let targetName = entry.name
    let kind: Pick<typeof entry, 'isFile' | 'isDirectory'> = entry
    if (entry.isSymbolicLink()) {
      const target = await resolveInsideWorkingDirectory(path)
      if (!target.ok) {
        continue
      }
      const info = await stat(target.absolute).catch(() => null)
      if (!info) {
        continue
      }
      kind = info
      targetName = basename(target.absolute)
    }
    const folder = kind.isDirectory()
    if (folder && (IGNORED_DIRECTORY_NAMES.has(entry.name) || IGNORED_DIRECTORY_NAMES.has(targetName))) {
      continue
    }
    if (!folder && (!kind.isFile() || isSensitiveFileName(entry.name) || isSensitiveFileName(targetName))) {
      continue
    }
    const quoted = match[1] !== undefined || /\s|[.,;:!?)]$/u.test(path)
    const suffix = folder ? '/' : quoted ? '" ' : ' '
    choices.push(`@${quoted ? '"' : ''}${path}${suffix}`)
  }
  return [choices.sort(), match[0]]
}

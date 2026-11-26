import type { Message } from '../types.ts'
import { expandClipboardMarkers } from '../clipboard/pending.ts'
import { readMentionedFiles } from '../files/mentions.ts'
import { extractImagePaths } from '../images/load.ts'
import { takePendingImages } from '../images/pending.ts'

export async function buildUserMessage(input: string): Promise<Message | null> {
  const images = takePendingImages()
  const files = await readMentionedFiles(input)
  const { text, attachments } = await extractImagePaths(input)

  images.push(...attachments)
  const stripped = images.length > 0 ? text : input
  const content = [expandClipboardMarkers(stripped), ...files].filter(Boolean).join('\n\n')

  if (!content && images.length === 0) {
    return null
  }

  const message: Message = { role: 'user', content }
  if (images.length > 0) {
    message.images = images
  }

  return message
}

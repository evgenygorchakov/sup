import type { ModelListResult } from '../types.ts'
import { Config } from '../../config.ts'
import { request } from './client.ts'

const MODELS_REQUEST_TIMEOUT_MS = 10_000

interface ModelEntry {
  id: string
  aliases: string[]
  status?: string
}

async function fetchModels(): Promise<ModelEntry[]> {
  const response = await request('v1/models', {
    signal: AbortSignal.timeout(MODELS_REQUEST_TIMEOUT_MS),
  })
  const payload = await response.json() as { data?: { id?: unknown, aliases?: unknown, status?: { value?: unknown } }[] }
  if (!Array.isArray(payload?.data)) {
    throw new Error('llama.cpp /v1/models did not return a model list')
  }

  return payload.data
    .filter((entry): entry is typeof entry & { id: string } => typeof entry?.id === 'string' && entry.id.length > 0)
    .map(entry => ({
      id: entry.id,
      aliases: Array.isArray(entry.aliases) ? entry.aliases.filter((alias): alias is string => typeof alias === 'string') : [],
      status: typeof entry.status?.value === 'string' ? entry.status.value : undefined,
    }))
    .sort((first, second) => first.id.localeCompare(second.id))
}

export async function listInstalledModels(): Promise<ModelListResult> {
  try {
    return { ok: true, models: (await fetchModels()).map(entry => entry.id) }
  }
  catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/** Routers can expose several models; never load an arbitrary one just because it sorts first. */
export async function resolveDefaultModel(): Promise<string | null> {
  const models = await fetchModels()
  const loaded = models.filter(model => model.status === 'loaded')
  if (loaded.length === 1) {
    return loaded[0]!.id
  }
  return models.length === 1 ? models[0]!.id : null
}

export async function checkConfiguredModel(): Promise<string | null> {
  const models = await fetchModels()
  if (models.some(model => model.id === Config.MODEL || model.aliases.includes(Config.MODEL))) {
    return null
  }
  const available = models.length ? ` Available models: ${models.map(model => model.id).join(', ')}.` : ' No models are available.'
  return `Model ${Config.MODEL} is not available from llama.cpp at ${Config.LLAMACPP_HOST}.${available} Set MODEL to a listed ID or leave it empty to choose at startup.`
}

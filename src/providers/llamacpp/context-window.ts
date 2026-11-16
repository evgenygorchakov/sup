import { Config } from '../../config.ts'
import { gray, yellow } from '../../utils/colors.ts'
import { LlamaCppHttpError, request } from './client.ts'

const PROBE_REQUEST_TIMEOUT_MS = 10_000

interface LlamaCppPropsResponse {
  n_ctx?: unknown
  default_generation_settings?: { n_ctx?: unknown }
  model_alias?: unknown
  model_path?: unknown
}

let resolvedTokenLimit: number | null = null

function readServerContextLength(props: LlamaCppPropsResponse): number | null {
  const candidates = [props.default_generation_settings?.n_ctx, props.n_ctx]
  for (const value of candidates) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value
    }
  }
  return null
}

function readServerModelName(props: LlamaCppPropsResponse): string {
  if (typeof props.model_alias === 'string' && props.model_alias.length > 0) {
    return props.model_alias
  }
  if (typeof props.model_path === 'string' && props.model_path.length > 0) {
    const basename = props.model_path.split(/[/\\]/).pop()
    if (basename) {
      return basename
    }
  }
  return Config.MODEL
}

async function fetchProps(model: string, signal?: AbortSignal): Promise<LlamaCppPropsResponse | null> {
  const timeout = AbortSignal.timeout(PROBE_REQUEST_TIMEOUT_MS)
  // Router GETs must name a model. Probing must not load it into GPU memory.
  const query = new URLSearchParams({ model, autoload: 'false' })
  try {
    const response = await request(`props?${query}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    return await response.json() as LlamaCppPropsResponse
  }
  catch (error) {
    if (error instanceof LlamaCppHttpError
      && (error.status === 503 || (error.status === 400 && error.detail === 'model is not loaded'))) {
      return null
    }
    throw error
  }
}

function reportUndetected(reason: string): void {
  const fallback = resolvedTokenLimit === null ? '' : ` Using ${resolvedTokenLimit} tokens from CONTEXT_WINDOW_TOKEN_LIMIT.`
  console.warn(yellow(`Could not detect context length from llama.cpp server: ${reason}.${fallback}`))
}

export async function initializeContextWindow(): Promise<void> {
  const requestedLimit = Config.CONTEXT_WINDOW_TOKEN_LIMIT
  resolvedTokenLimit = requestedLimit

  let props: LlamaCppPropsResponse | null
  try {
    props = await fetchProps(Config.MODEL)
  }
  catch (error) {
    reportUndetected(error instanceof Error ? error.message : String(error))
    return
  }

  if (props === null) {
    const detail = requestedLimit === null ? 'known after the first reply' : `${requestedLimit} tokens from CONTEXT_WINDOW_TOKEN_LIMIT, pending server limit`
    console.warn(gray(`Model ${Config.MODEL} is not ready yet; the first request may wait for loading (context: ${detail}).`))
    return
  }

  const serverMax = readServerContextLength(props)
  if (serverMax === null) {
    reportUndetected('/props did not report n_ctx')
    return
  }

  resolvedTokenLimit = requestedLimit === null ? serverMax : Math.min(requestedLimit, serverMax)
  const detail = resolvedTokenLimit === serverMax ? `${serverMax} tokens` : `${resolvedTokenLimit} of ${serverMax} tokens`
  console.warn(gray(`Connected to llama.cpp (model ${readServerModelName(props)}, context: ${detail})`))
}

export function getContextWindowTokenLimit(): number | null {
  return resolvedTokenLimit
}

/** The router can load or reload a model with a different effective context size. */
export async function refreshContextWindow(signal?: AbortSignal): Promise<void> {
  const model = Config.MODEL
  try {
    const props = await fetchProps(model, signal)
    if (Config.MODEL !== model || props === null) {
      return
    }
    const serverMax = readServerContextLength(props)
    if (serverMax !== null) {
      resolvedTokenLimit = Config.CONTEXT_WINDOW_TOKEN_LIMIT === null
        ? serverMax
        : Math.min(Config.CONTEXT_WINDOW_TOKEN_LIMIT, serverMax)
    }
  }
  catch { /* A failed metadata refresh must not discard a completed reply. */ }
}

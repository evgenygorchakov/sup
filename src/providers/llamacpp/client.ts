import { Config } from '../../config.ts'

export class LlamaCppHttpError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    const hint = status === 401 || status === 403 ? ' Check LLAMACPP_API_KEY.' : ''
    super(`llama.cpp HTTP ${status}${detail ? `: ${detail}` : ''}.${hint}`)
    this.status = status
    this.detail = detail
  }
}

/** The host is the server root, including any reverse-proxy path prefix. */
export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (Config.LLAMACPP_API_KEY) {
    headers.set('Authorization', `Bearer ${Config.LLAMACPP_API_KEY}`)
  }

  let response: Response
  try {
    response = await fetch(`${Config.LLAMACPP_HOST.replace(/\/+$/, '')}/${path}`, { ...init, headers })
  }
  catch (error) {
    if (init.signal?.aborted) {
      throw error
    }
    throw new Error(`Could not reach llama.cpp at ${Config.LLAMACPP_HOST}. Check LLAMACPP_HOST and that Llama App or llama serve is running.`, { cause: error })
  }

  if (!response.ok) {
    let detail = await response.text()
    try {
      const payload = JSON.parse(detail)
      if (typeof payload?.error?.message === 'string') {
        detail = payload.error.message
      }
    }
    catch { /* Some servers return plain-text errors. */ }
    throw new LlamaCppHttpError(response.status, detail)
  }

  return response
}

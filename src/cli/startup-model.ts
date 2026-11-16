import type { ChatProvider } from '../providers/types.ts'
import { Config } from '../config.ts'

type SelectModel = (models: string[]) => Promise<string | null>

/** Selection is optional: scripts must explicitly name a model when the choice is ambiguous. */
export async function resolveStartupModel(provider: ChatProvider, selectModel?: SelectModel): Promise<'configured' | 'auto' | 'selected' | null> {
  if (Config.MODEL) {
    const problem = await provider.checkConfiguredModel?.()
    if (problem) {
      throw new Error(problem)
    }
    return 'configured'
  }

  const model = await provider.resolveDefaultModel()
  if (model) {
    Config.MODEL = model
    return 'auto'
  }

  const result = await provider.listInstalledModels()
  if (!result.ok) {
    throw new Error(`Could not list models from ${Config.PROVIDER} at ${provider.host}: ${result.error}`)
  }
  if (result.models.length === 0) {
    throw new Error(`No models available from ${Config.PROVIDER} at ${provider.host}. Add a model to your server or app first.`)
  }
  if (result.models.length === 1) {
    Config.MODEL = result.models[0]!
    return 'auto'
  }
  if (!selectModel) {
    throw new Error(`Several models are available from ${Config.PROVIDER}. Set MODEL to one of: ${result.models.join(', ')}. Run in an interactive terminal to choose from a menu.`)
  }

  const selected = await selectModel(result.models)
  if (selected === null) {
    return null
  }
  Config.MODEL = selected
  return 'selected'
}

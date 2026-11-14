import type { CommandEnv, CommandResult, SlashCommand } from './types.ts'
import { renderSkillContent, skills } from '../skills/registry.ts'
import { gray, red } from '../utils/colors.ts'
import { autoModeCommand } from './list/auto-mode.ts'
import { clearCommand } from './list/clear.ts'
import { clipboardCommand } from './list/clipboard.ts'
import { exitCommand } from './list/exit.ts'
import { helpCommand } from './list/help.ts'
import { modelCommand } from './list/model.ts'
import { planModeCommand } from './list/plan-mode.ts'
import { runPlanCommand } from './list/run-plan.ts'
import { searchProviderCommand } from './list/search-provider.ts'
import { showThinkingCommand } from './list/show-thinking.ts'
import { skillsCommand } from './list/skills.ts'
import { sttCommand } from './list/stt.ts'
import { tempCommand } from './list/temp.ts'
import { thinkingCommand } from './list/thinking.ts'
import { ttsCommand } from './list/tts.ts'
import { verboseCommand } from './list/verbose.ts'

const builtinCommands: SlashCommand[] = [
  exitCommand,
  helpCommand,
  clearCommand,
  modelCommand,
  searchProviderCommand,
  runPlanCommand,
  planModeCommand,
  autoModeCommand,
  thinkingCommand,
  showThinkingCommand,
  verboseCommand,
  tempCommand,
  ttsCommand,
  sttCommand,
  clipboardCommand,
  skillsCommand,
]

const builtinNames = new Set(builtinCommands.map(command => command.name))

const skillCommands: SlashCommand[] = skills
  .filter(skill => !builtinNames.has(skill.name.toLowerCase()))
  .map(skill => ({
    name: skill.name.toLowerCase(),
    description: skill.description,
    isSkill: true,
    run: (context) => {
      const task = context.args.join(' ')
      const instruction = task
        ? `Apply this skill to the following task:\n${task}`
        : 'Carry out this skill now, asking for missing details if the instructions require them.'

      context.messages.push({ role: 'user', content: [renderSkillContent(skill), '', instruction].join('\n') })
      console.warn(gray(`Loaded skill "${skill.name}"…`))

      return { kind: 'run' }
    },
  }))

export const commands: SlashCommand[] = [...builtinCommands, ...skillCommands]

const commandsByName = new Map(commands.map(command => [command.name, command]))

export async function runSlashCommand(input: string, env: CommandEnv): Promise<CommandResult> {
  const parts = input.slice(1).trim().split(/\s+/)
  const name = (parts[0] ?? '').toLowerCase() || 'help'
  const args = parts.slice(1)
  const command = commandsByName.get(name)

  if (!command) {
    console.warn(red(`Unknown command: /${name}. Type /help.`))
    return { kind: 'continue' }
  }

  return await command.run({ ...env, args, commands })
}

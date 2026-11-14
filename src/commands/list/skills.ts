import type { CommandContext, CommandResult, SlashCommand } from '../types.ts'
import { skills, skillsDir } from '../../skills/registry.ts'
import { bold, brightGreen, gray } from '../../utils/colors.ts'

function run(context: CommandContext): CommandResult {
  if (skills.length === 0) {
    console.warn(gray(`No skills in ${skillsDir} yet.`))
    return { kind: 'continue' }
  }

  console.warn(bold(brightGreen('\nSkills:')))
  for (const skill of skills) {
    const command = context.commands.find(command => command.isSkill && command.name === skill.name.toLowerCase())
    const label = command ? `/${command.name}` : `${skill.name} (model only)`
    console.warn(`  ${brightGreen(label)} ${gray(`— ${skill.description}`)}`)
  }
  console.warn(gray('\nThe model loads a skill on demand via the skill tool. Run a skill command with /<name> [task].'))
  return { kind: 'continue' }
}

export const skillsCommand: SlashCommand = {
  name: 'skills',
  description: 'List available skills and their commands.',
  run,
}

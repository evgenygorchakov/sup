# sup

A terminal coding agent for models you run through [Ollama](https://ollama.com) or [llama.cpp](https://github.com/ggml-org/llama.cpp). Ask it to explore a codebase, edit files, or run tests without leaving your terminal. Inspired by Claude Code, with local inference and no runtime npm dependencies.

- **Your models.** Connect to either backend, pick a model from the server, and switch models during a session.
- **Your workflow.** Work interactively, review a plan before execution, or let auto mode approve edits as the agent works.
- **Project context.** Load `AGENTS.md` and reusable skills from your project. Save sessions locally and resume them later.
- **Beyond code.** Read web pages, search through Ollama or SearxNG, and attach images for vision models. Local dictation and spoken answers are optional.

```sh
cd your-project
sup "Trace how configuration is loaded and explain which values take precedence."
# The answer streams in your terminal; the session stays open for follow-up questions.
```

[Getting started](#getting-started) · [Configuration](#configuration) · [Working with sup](#working-with-sup) · [Project instructions and skills](#project-instructions-and-skills) · [Optional features](#optional-features) · [Permissions](#permissions)

---

## Getting started

You need **Node.js 22.18+**, npm, Git, and a model that supports tool calling. The shell tool uses Bash. Development runs on Fedora 42 under WSL; models have only been tested in the **27–35B range**.

### 1. Start a model server

Choose one backend:

- **Ollama:** install [Ollama](https://ollama.com), start it with `ollama serve` if it is not already running, and run `ollama pull <model>` in another terminal. Replace `<model>` with the tool-capable model you want to use.
- **llama.cpp:** install [llama.cpp](https://github.com/ggml-org/llama.cpp) and start your GGUF model with `llama-server -m /path/to/model.gguf --jinja`. Replace the path with your model file and keep the server running.

### 2. Install sup

```sh
git clone https://github.com/evgenygorchakov/sup.git
cd sup
cp .env.example .env
npm link
```

The CLI runs its TypeScript source directly, so there is no build step. `npm link` makes `sup` available on your PATH; keep this checkout where you installed it.

Edit `.env` in the **sup checkout** to match your backend:

| Backend | `PROVIDER` | Server setting and default |
| --- | --- | --- |
| Ollama | `ollama` | `OLLAMA_HOST=http://127.0.0.1:11434` |
| llama.cpp | `llamacpp` | `LLAMACPP_HOST=http://127.0.0.1:8080` |

Leave `MODEL` empty to use the most recently pulled Ollama model or the model reported by llama.cpp. Set `MODEL` explicitly if you want a particular one. No API key is needed for local inference.

### 3. Open your project

From the directory you want the agent to work in:

```sh
sup
```

Ask a question or describe a task. Use `/help` to see the available commands and `/exit` to quit.

> **sup starts in auto mode:** file edits and web requests run without approval. To review them first, start with `USE_AUTO_MODE=false sup`. See [Permissions](#permissions) for shell behavior.

## Configuration

Settings come from `.env` in the sup checkout, regardless of the directory you launch it from. **Environment variables override `.env`**, so you can change settings for one session:

```sh
LANGUAGE=Russian USE_AUTO_MODE=false sup
```

The main settings are:

| Setting | Default | Purpose |
| --- | --- | --- |
| `PROVIDER` | `ollama` | Model backend: `ollama` or `llamacpp`. |
| `MODEL` | Auto-detected | Model to use at startup. |
| `LANGUAGE` | User's language | Language requested in the system prompt. |
| `USE_AUTO_MODE` | `true` | Approve file edits and web requests automatically. |
| `USE_PLAN_MODE` | `false` | Start by proposing a plan for approval. |
| `USE_SHELL_TOOL` | `true` | Allow the agent to run Bash commands. |
| `USE_JOURNAL` | `false` | Save conversations and tool activity for resuming. |
| `TEMPERATURE` | Unset | Override model/server sampling temperature. |

See [`.env.example`](.env.example) for all settings, including context limits, timeouts, streaming, and loop detection. Slash commands change the current session without rewriting `.env`.

Use `sup --llama` or `sup --provider llamacpp` to select llama.cpp for one run; `sup --provider ollama` selects Ollama.

---

## Working with sup

Use **Shift+Tab** at the prompt to cycle between normal, auto, and plan modes. Press **Esc** during a response to interrupt it; completed tool actions are kept.

| Command | What it does |
| --- | --- |
| `/model` | Choose a model available on the current backend. |
| `/plan-mode on` | Investigate the next task and propose a plan before executing it. |
| `/auto-mode off` | Return to normal mode, with approval for edits and web requests. |
| `/run-plan` | List saved plans; `/run-plan 1` executes the first one. |
| `/skills` | List project skills; `/skills <name> <task>` loads one for a task. |
| `/search-provider` | Choose Ollama or SearxNG for web search. |
| `/thinking` | Toggle thinking for Ollama models that support it. |
| `/show-thinking` | Show or hide thinking text in the terminal. |
| `/temp` | Set temperature, or use `/temp default` to leave it to the model/server. |
| `/verbose` | Toggle full tool output. |
| `/clear` | Clear conversation history. |
| `/help`, `/exit` | Show all commands or quit. |

### Review a plan

Enable `/plan-mode on`, then describe your task. sup investigates with read-only tools and proposes a Markdown plan. Reply with `y` to proceed, `a` to proceed with auto approval for this task, `n` to reject it, or text to revise it.

Approved plans are saved under `.sup/plans/`. After approval, sup returns to the previous mode. Plan approval requires an interactive terminal.

### Resume a session

Enable `USE_JOURNAL=true` in `.env` before starting a session. sup stores its messages and tool activity under `.sup/runs/` in your project. From that same directory:

```sh
sup --resume             # Continue the latest saved run.
sup --resume=<run-id>    # Use a directory name from .sup/runs/.
```

Journaling must also be enabled when resuming. It is off by default.

### Attach an image

Include an image path in your message, such as `Explain the error in ./screenshot.png`, or press **Ctrl+V** to attach a clipboard image. Use a vision-capable model. Clipboard capture uses Windows PowerShell in WSL, `pngpaste` on macOS, or `wl-paste` / `xclip` on Linux.

## Project instructions and skills

Put **`AGENTS.md` in the directory where you launch sup** to add project instructions to its system prompt.

For reusable workflows, create `.sup/skills/<name>/SKILL.md`. For example, `.sup/skills/review/SKILL.md`:

```markdown
---
description: Review changes for bugs and missing tests.
---
Read the diff and the affected code. Report concrete problems with file paths
and explain how to reproduce them. Do not edit files during the review.
```

Skills are discovered at startup. sup exposes their descriptions to the model and loads the full instructions on demand. You can also invoke this example with `/review` or `/skills review`.

Set `USE_CLAUDE_SKILLS=true` to also load skills from your project's `.claude/skills/`. A skill in `.sup/skills/` takes precedence over one with the same name.

## Optional features

These features need additional services or credentials:

| Feature | Setup |
| --- | --- |
| **Web search** | The default search provider calls Ollama's hosted API and requires `OLLAMA_API_KEY`. For SearxNG, set `WEB_SEARCH_PROVIDER=searxng` and `WEB_SEARCH_HOST`; see the [SearxNG setup guide](optional/searxng/README.md). |
| **Dictation** | Install the local Whisper service, enable `USE_STT=true`, and press **Ctrl+G** to record. Press Enter to send, Ctrl+G again to insert the text, or Esc to cancel. |
| **Spoken answers** | Install the local Silero service and enable `USE_TTS=true`. Use `/tts` to toggle speech during a session. |

The [optional features overview](optional/README.md) links to the service instructions. The [voice setup guide](optional/voice/README.md) is in Russian and targets Fedora 42 in WSL2.

Model inference can stay local while web tools make network requests: search queries go to the selected search service, and `fetch_url` retrieves public web pages without a search API key.

## Permissions

| Tool or action | Normal mode | Auto mode (default) |
| --- | --- | --- |
| Read and search project files | Runs automatically | Runs automatically |
| Write or edit files | Asks for approval | Runs automatically |
| Fetch a URL or search the web | Asks for approval | Runs automatically |
| Allowlisted shell commands | Runs automatically | Runs automatically |
| Other shell commands | Asks for approval | Asks for approval |

At an approval prompt, accept, reject, or type feedback for the agent.

- **File tools** stay inside the working directory, including when resolving symlinks. They refuse filenames matching sensitive patterns such as `.env`, private keys, and credentials. File writes also refuse paths inside `.git` and `.sup`.
- **Shell commands run with your user permissions, without a sandbox.** The file tools' path and filename restrictions do not apply to Bash. Set `USE_SHELL_TOOL=false` to disable it.
- **`sup --dangerously-skip-permissions`** bypasses tool approval prompts for the session. File-tool restrictions still apply.

<div align="center">

# Claude Inspector

**A Mac app that shows you exactly what Claude Code sends to the API, and what comes back.**

[Install](#install) · [Usage](#proxy-mode) · [AI Analysis](#ai-analysis) · [What You'll Learn](#what-youll-learn) · [Privacy](#privacy)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/kangraemin/claude-inspector)](https://github.com/kangraemin/claude-inspector/releases/latest)

**English** | [한국어](README.ko.md)

</div>

You type one line into Claude Code, Anthropic's AI coding tool for the terminal. The request that leaves your machine also carries your CLAUDE.md files, rules, memory, tool definitions and the conversation so far. Claude Inspector sits between Claude Code and the API, captures each request, and labels which part came from where.

<p align="center">
  <img src="public/screenshots/en-2.png" width="100%" alt="Claude Inspector with a captured request selected: chips for each injected CLAUDE.md, rule, memory and skill, and a popover breaking the cost down into cache read, cache write, uncached input and output" />
</p>
<p align="center"><sub>Screenshot from v1.1.4. Tab names and the cost formula have changed since.</sub></p>

## Install

```bash
brew install --cask kangraemin/tap/claude-inspector
```

Or download the `.dmg` for Apple Silicon (arm64) or Intel (x64) from [Releases](https://github.com/kangraemin/claude-inspector/releases/latest).

```bash
brew update && brew upgrade --cask claude-inspector   # upgrade
brew uninstall --cask claude-inspector                # remove
```

## Proxy Mode

```mermaid
flowchart LR
    CC["Claude Code CLI"] -->|"http://localhost:9090"| P["Inspector proxy<br/>(127.0.0.1)"]
    P -->|HTTPS| API["api.anthropic.com"]
    API -->|"response, passed on chunk by chunk"| P
    P --> CC
    P -.->|"copy of request + response"| UI["App window"]
```

1. Click **Start Proxy**.
2. Run Claude Code through it:

   ```bash
   ANTHROPIC_BASE_URL=http://localhost:9090 claude
   ```

3. Each request appears in the list as it happens. Click one to open it.

If port 9090 is taken, the app picks a free port and updates the command for you to copy.

| Tab | What it shows |
|---|---|
| **AI Analysis** | A step-by-step explanation of the requests you select |
| **Request** | The full JSON body as a collapsible tree, with size, tokens and estimated cost |
| **Response** | The reply, rebuilt into one JSON object when it was streamed |
| **Anatomy** | Each injected piece on its own: CLAUDE.md, rules, memory, slash commands, skills, sub-agents, MCP calls |
| **Size** | What fills the request: system prompt, tool definitions, injected text, tool results. Click a row for its largest pieces |
| **Tool Flow** | Question → tool call → result → answer, in order, with results sent for the first time marked |
| **Compare** | Only what was added, removed or changed since an earlier request. Defaults to the previous one in the same conversation |

**Save** exports captures as JSON, one file per session, and **Open** loads them back, so you can study a capture without running Claude Code. **Share** saves a copy with your account name, emails and common key formats hidden. The interface switches between English and Korean.

## AI Analysis

Raw JSON tells you what was sent, not why. Select some requests (click to toggle, Shift+click for a range) and press the analyze button. The app runs your own `claude` CLI with the Sonnet model and returns:

- numbered steps, each linked to its requests; clicking a **Request #N** badge opens that request and scrolls to the tool call
- a Mermaid flowchart of the session
- advice on trimming the instruction files it found (on by default; there is a toggle)
- a chat box for follow-up questions

This needs the `claude` command installed and signed in, and it uses your own Claude usage.

## Worth a look in the code

**Watching a stream without holding it up.** Claude Code expects the answer to stream. The proxy writes each chunk to the client as it arrives, keeps a copy, and only after the stream ends rebuilds the message from its server-sent events. See [main/proxy.js](main/proxy.js) and [main/sse.js](main/sse.js).

**Turning one blob of text into labelled parts.** CLAUDE.md files, rules and memory arrive as text inside `<system-reminder>` blocks. The app splits them on their `Contents of <path> (<description>):` headers and labels each as global, local, rule or memory. Clicking a chip opens the JSON tree at those lines. See [public/js/mechanisms.js](public/js/mechanisms.js) and [public/js/chips.js](public/js/chips.js).

**Telling sessions apart without a session ID.** For requests with more than one message, the app takes the first user message, removes text Claude Code injected, and hashes the first 200 characters. Requests with the same hash get the same colour. See [main/session.js](main/session.js).

**Fitting a session into one prompt.** Each request repeats the ones before it. Before analysis the app orders captures oldest first and lists only the tools and mechanisms that are new since the previous main request. See `summarizeCaptures` in [public/js/prompts.js](public/js/prompts.js).

## What You'll Learn

Things to look for once you have a few captures:

- **How much rides along with a short message.** Send `hello`, then open Anatomy to see the instruction files attached to it.
- **How the conversation grows.** Open Compare on a later request: the model's tool call and its result are what got added.
- **When MCP tools load.** Look for a `ToolSearch` call followed by an `mcp__…` call.
- **How slash commands and skills differ.** A command shows up as a `<command-message>` block; a skill the model picked shows up as a `Skill` tool call with its result.
- **What an edit to CLAUDE.md changes.** Ask the same thing before and after the edit, then pick the two requests in Compare.
- **What an MCP server costs.** Capture once with it on and once with it off, then compare the MCP row in Size.
- **What a sub-agent receives.** Find an `Agent` or `Task` call, then the short request that follows it.

Claude Code changes often, so trust your own capture over any fixed number.

## Privacy

- The proxy listens on `127.0.0.1` only and forwards to `api.anthropic.com`.
- Captures stay in memory, the latest 50, unless you press Save. Saved files contain your full prompts.
- Share finds personal details by pattern. Names, company details and code inside the conversation stay, so read the file before you hand it out.
- **AI Analysis sends data to Claude** through your CLI: shortened request summaries and, for the trimming advice, the full text of the instruction files it found.
- The app sends usage events to Google Analytics, such as app opened, tab viewed, and the model name of a captured request, under a random ID that is new on each launch. Prompt and response text is not included. There is no off switch in the app. A copy you build or run from source sends nothing unless you set your own `GA4_MEASUREMENT_ID` and `GA4_API_SECRET`.
- It loads its tips from GitHub, and Mermaid from a public CDN the first time an analysis draws a flow chart.

## Known limits

- Cost is an estimate at API list prices dated 2026-12-25, for subscribers too. A model missing from the table shows "price unknown".
- AI analysis calls your own `claude` at most 100 times per launch.
- Session grouping and sub-agent detection are guesses from message content and count. A request with a single message gets its own group.
- Versions up to 1.2.1 had no update files on the release page. From 1.2.2 the app can update itself.
- Releases are for macOS. A `dist:win` build script exists, but no Windows build is in the latest release.

## Development

```bash
git clone https://github.com/kangraemin/claude-inspector.git
cd claude-inspector
npm install
npm start            # run the app
npm run test:unit    # parsing, prompts and pricing (Node test runner)
npm run test:e2e     # clicks through the real app with Playwright
```

The end-to-end tests use a fake API server and a fake `claude`, so they cost nothing to run.

| Path | Role |
|---|---|
| `main.js` | App start and shutdown |
| `main/` | Proxy, stream rebuilding, `claude -p` calls, export, updates, usage events |
| `preload.js` | The bridge between `main/` and the interface |
| `public/` | The interface: `index.html`, `style.css` and plain JavaScript modules in `js/`, no framework or bundler |
| `tests/` | Unit and end-to-end tests |

## License

[MIT](LICENSE)

# notebooklm-client

[English](#english) | [中文](#中文)

---

<a id="english"></a>

Standalone Node.js/TypeScript CLI & library for Google's [**Gemini Notebook**](https://notebook.google.com/) (formerly NotebookLM) — generate audio podcasts, reports, slides, quizzes, videos, infographics, data tables, flashcards, and comics; inspect AI usage quotas; toggle Web search grounding; manage notebooks; and chat with Gemini 4 reasoning + citations.

> **Project Status (Maintenance Mode):**
> - Google rebranded **NotebookLM** to **Gemini Notebook** (`notebook.google.com`, with `notebooklm.google.com` 301-redirecting) and rolled out **Gemini 4 reasoning models** in December 2026.
> - This repository is maintained as a lightweight, zero-Python Node.js/TypeScript client (`import { NotebookClient }`) with low-touch fixes and protocol updates.
> - Looking for a full-featured Python CLI / MCP server / Android gRPC client? Check out [`teng-lin/notebooklm-py`](https://github.com/teng-lin/notebooklm-py).
> - Google's official [Gemini Notebook API](https://developers.google.com/notebook/docs) is currently in early Public Preview (notebooks and sources only; chat and Studio artifact generation are on Google's roadmap). We will revisit this project as the official API matures.

## Requirements

- **Node.js 20+**
- **Google Chrome** — only needed for first-time login
- A Google account with Gemini Notebook access

## Install

```bash
npm i notebooklm-client
```

Or from source:

```bash
git clone https://github.com/icebear0828/notebooklm-client.git && cd notebooklm-client
npm install
npm run build
```

## Quick Start

### 1. Login (one-time)

```bash
npx notebooklm export-session
# Opens Chrome → log in to Google → done
```

### 2. Use

```bash
# List notebooks
npx notebooklm list --transport auto

# Generate audio podcast from a URL
npx notebooklm audio --transport auto --url "https://en.wikipedia.org/wiki/TypeScript" -o ./output -l en

# Generate audio podcast from a topic (debate format, short)
npx notebooklm audio --transport auto --topic "quantum computing" -o ./output --format debate --length short

# Generate a report (briefing doc, study guide, blog post, or custom)
npx notebooklm report --transport auto --url "https://example.com/article" -o ./output --template study_guide

# Generate slides
npx notebooklm slides --transport auto --url "https://example.com/article" -o ./output --instructions "Focus on key takeaways"

# Generate a quiz
npx notebooklm quiz --transport auto --url "https://example.com/article" -o ./output --difficulty medium

# Generate flashcards
npx notebooklm flashcards --transport auto --url "https://example.com/article" -o ./output

# Generate a video overview
npx notebooklm video --transport auto --url "https://example.com/article" -o ./output --format explainer --style whiteboard

# Generate an infographic
npx notebooklm infographic --transport auto --url "https://example.com/article" -o ./output --orientation landscape --style professional

# Generate a data table
npx notebooklm data-table --transport auto --url "https://example.com/article" -o ./output --instructions "Compare by category"

# Generate a comic (Nano Banana 3)
npx notebooklm comic --transport auto --url "https://example.com/article" -o ./output --style default --length one_page

# Analyze content
npx notebooklm analyze --transport auto --url "https://example.com/paper.pdf" --question "What are the key findings?"

# Chat with a notebook (Gemini 4 reasoning + citations)
npx notebooklm chat <notebook-id> --transport auto --question "Summarize this" --with-citations

# Toggle Web search grounding & inspect connected toolsets
npx notebooklm web-search <notebook-id> on --transport auto
npx notebooklm toolsets <notebook-id> --transport auto

# Check AI usage quota (5h rolling & weekly % used/left + per-feature cost table)
npx notebooklm quota --transport auto
npx notebooklm quota --transport auto --all

# Show notebook details
npx notebooklm detail <notebook-id> --transport auto

# Add a source to an existing notebook (file / URL / text)
npx notebooklm source add <notebook-id> --transport auto --file ./report.pdf
npx notebooklm source add <notebook-id> --transport auto --url https://example.com/doc.pdf
npx notebooklm source add <notebook-id> --transport auto --text "..." --title "My Note"

# Diagnose issues
npx notebooklm diagnose
```

## CLI Reference

### Shared options

```
  --transport <mode>       auto | browser (default: browser)
  --home <dir>             Config directory (default: ~/.notebooklm)
  --session-path <path>    Custom session file path
  --headless               Run browser without visible window
  --chrome-path <path>     Chrome executable path
  --proxy <url>            Proxy URL (http/socks5/socks5h, or set HTTPS_PROXY env)
```

### Commands

| Command | Description |
|---------|-------------|
| `export-session` | Login via browser and save session |
| `import-session <file\|json>` | Import session from file or JSON string |
| `list` | List all notebooks |
| `detail <id>` | Show notebook title and sources |
| `source add <id>` | Add a source (`--file` / `--url` / `--text`) to an existing notebook |
| `chat <id> --question "..."` | Chat with a notebook (`--model`, `--with-citations`, `--source-ids`) |
| `models` | List available chat model options (`--json`) |
| `quota` | Show 5h rolling & weekly AI usage (% used/left + per-feature cost table; `--all`, `--json`) |
| `toolsets <id>` | List connected apps & toolset toggles (including Web search; `--json`) |
| `web-search <id> <on\|off>` | Toggle Web search grounding on or off for a notebook |
| `audio` | Generate audio podcast |
| `report` | Generate a report (briefing doc, study guide, blog post, custom) |
| `video` | Generate a video overview |
| `quiz` | Generate a quiz |
| `flashcards` | Generate flashcards |
| `infographic` | Generate an infographic |
| `slides` | Generate a slide deck |
| `data-table` | Generate a data table |
| `comic` | Generate a comic (Nano Banana 3) |
| `analyze` | Analyze content with a question |
| `diagnose` | Generate diagnostic report for troubleshooting |
| `skill install` | Install AI agent skill (Claude Code / Codex) |

### Source options (shared by all generation commands)

```
  --url <url>              Source URL
  --text <text>            Source text content
  --file <path>            Local file (pdf, txt, md, docx, csv, pptx, epub, mp3, wav, etc.)
  --topic <topic>          Research topic (web search)
  --research-mode <mode>   fast or deep (default: fast)
```

### `chat` options

```
  --question <q>           Question to ask (required)
  --source-ids <ids>       Comma-separated source IDs (default: all)
  --model <name>           Model option name from `notebooklm models` (default: server default)
  --with-citations         Output JSON with answer text, Gemini 4 thinking chain, and per-citation metadata
```

### `quota` options

```
  --all                    Show all 34 raw action codes (including unlabeled internal actions)
  --json                   Output raw QuotaSummary JSON
```

### `audio` options

```
  -o, --output <dir>       Output directory (required)
  -l, --language <lang>    Audio language (default: en)
  --instructions <text>    Custom generation instructions
  --custom-prompt <prompt> Alias for --instructions
  --format <fmt>           deep_dive | brief | critique | debate
  --length <len>           short | default | long
  --keep-notebook          Keep notebook after completion
```

### `report` options

```
  -o, --output <dir>       Output directory (required)
  --template <t>           briefing_doc | study_guide | blog_post | custom (default: briefing_doc)
  --instructions <text>    Custom instructions (appended to template, or full prompt for custom)
  -l, --language <lang>    Output language (default: en)
```

### `video` options

```
  -o, --output <dir>       Output directory (required)
  --format <fmt>           explainer | brief | cinematic | short | whiteboard_animation
  --style <s>              auto | classic | whiteboard | kawaii | anime | watercolor | retro_print
  --instructions <text>    Custom instructions
  -l, --language <lang>    Output language (default: en)
```

### `quiz` / `flashcards` options

```
  -o, --output <dir>       Output directory (required)
  --instructions <text>    Custom instructions
  --quantity <q>           fewer | standard
  --difficulty <d>         easy | medium | hard
```

### `infographic` options

```
  -o, --output <dir>       Output directory (required)
  --instructions <text>    Custom instructions
  --orientation <o>        landscape | portrait | square
  --detail <d>             concise | standard | detailed
  --style <s>              auto | sketch_note | professional | bento_grid | editorial | instructional | bricks | clay | anime | kawaii | scientific
  -l, --language <lang>    Output language (default: en)
```

### `slides` options

```
  -o, --output <dir>       Output directory (required)
  --instructions <text>    Custom instructions
  --format <fmt>           detailed | presenter
  --length <len>           default | short
  -l, --language <lang>    Output language (default: en)
```

### `data-table` options

```
  -o, --output <dir>       Output directory (required)
  --instructions <text>    Custom instructions (describe desired table structure)
  -l, --language <lang>    Output language (default: en)
```

### `comic` options

```
  -o, --output <dir>       Output directory (required)
  --instructions <text>    Custom instructions / topic focus
  --style <s>              default | watercolor | kawaii | fantasy
  --orientation <o>        landscape | portrait
  --length <len>           one_page | medium | long
  -l, --language <lang>    Output language (default: en)
```

## Multi-Account

Use different config directories for different Google accounts:

```bash
# Default account
npx notebooklm list --transport auto

# Work account
npx notebooklm --home ~/.notebooklm-work list --transport auto

# Or via environment variable
NOTEBOOKLM_HOME=~/.notebooklm-work npx notebooklm list --transport auto
```

## Library API

```typescript
import { NotebookClient } from 'notebooklm-client';

const client = new NotebookClient();
await client.connect({ transport: 'auto' });

// List notebooks
const notebooks = await client.listNotebooks();

// Create notebook and add sources
const { notebookId } = await client.createNotebook();
await client.addUrlSource(notebookId, 'https://example.com');
await client.addTextSource(notebookId, 'Title', 'Content...');

// Chat
const detail = await client.getNotebookDetail(notebookId);
const { text } = await client.sendChat(notebookId, 'Summarize', detail.sources.map(s => s.id));

// Generate artifacts with typed options
const sourceIds = detail.sources.map(s => s.id);

await client.generateArtifact(notebookId, sourceIds, {
  type: 'audio', format: 'debate', length: 'short', instructions: 'Focus on key points',
});

await client.generateArtifact(notebookId, sourceIds, {
  type: 'report', template: 'study_guide', instructions: 'Include diagrams',
});

await client.generateArtifact(notebookId, sourceIds, {
  type: 'slide_deck', format: 'presenter', length: 'short',
});

await client.disconnect();
```

### Full API

```typescript
// Lifecycle
await client.connect(options)
await client.disconnect()
await client.exportSession(path?)
client.getTransportMode()

// Notebooks
await client.listNotebooks()                          // → NotebookInfo[]
await client.createNotebook()                         // → { notebookId, threadId }
await client.getNotebookDetail(notebookId)            // → { title, sources }
await client.deleteNotebook(notebookId)

// Sources
await client.addUrlSource(notebookId, url)            // → { sourceId, title }
await client.addTextSource(notebookId, title, text)   // → { sourceId, title }
await client.addFileSource(notebookId, filePath)       // → { sourceId }
await client.createWebSearch(notebookId, query, mode) // → { researchId }
await client.getSourceSummary(sourceId)               // → { summary }
await client.deleteSource(sourceId)

// Chat (Gemini 4 reasoning + citations)
await client.sendChat(notebookId, message, sourceIds, options?)            // → { text, thinking?, threadId }
await client.sendChatWithCitations(notebookId, message, sourceIds, opts?)  // → { text, thinking?, citations, threadId }
await client.listChatThreads(notebookId)                                   // → string[] (default thread is index 0)
await client.deleteChatThread(threadId)

// Models, Usage Quota & Toolsets (Web search / Connected Apps)
await client.listModelOptions()                                            // → { models, defaultModel }
await client.getQuotaSummary()                                             // → QuotaSummary (5h/weekly % + per-action cost)
await client.listNotebookToolsets(notebookId)                              // → ToolsetPreference[]
await client.setNotebookToolsetEnabled(notebookId, toolsetId, enabled)     // → ToolsetPreference
await client.setNotebookWebSearch(notebookId, enabled)                     // → ToolsetPreference
await client.listToolsetPreferences()                                      // → ToolsetPreference[]

// Studio (dynamic — always fetch types from server)
await client.getStudioConfig(notebookId)              // → StudioConfig
await client.getAccountInfo()                         // → AccountInfo

// Artifacts (low-level)
await client.generateArtifact(notebookId, sourceIds, options)
await client.getArtifacts(notebookId)                 // → ArtifactInfo[]
await client.getInteractiveHtml(artifactId)           // → string (HTML)
await client.downloadAudio(downloadUrl, outputDir)    // → filePath
await client.deleteArtifact(artifactId)

// High-level workflows (create notebook → add source → generate → download)
await client.runAudioOverview(options, onProgress?)   // → { audioPath, notebookUrl }
await client.runReport(options, onProgress?)          // → { htmlPath, notebookUrl }
await client.runVideo(options, onProgress?)           // → { videoUrl, notebookUrl }
await client.runQuiz(options, onProgress?)            // → { htmlPath, notebookUrl }
await client.runFlashcards(options, onProgress?)      // → { htmlPath, notebookUrl }
await client.runInfographic(options, onProgress?)     // → { htmlPath, notebookUrl }
await client.runSlideDeck(options, onProgress?)       // → { htmlPath, notebookUrl }
await client.runDataTable(options, onProgress?)       // → { htmlPath, notebookUrl }
await client.runComic(options, onProgress?)           // → { pdfPath?, panelPaths, notebookUrl }
await client.runAnalyze(options, onProgress?)         // → { answer, notebookUrl }
```

### Artifact types & options

| Type | Code | Options |
|------|------|---------|
| Audio | 1 | `format`, `length`, `instructions`, `language` |
| Report | 2 | `template`, `instructions`, `language` |
| Video | 3 | `format`, `style`, `instructions`, `language` |
| Quiz | 4 | `instructions`, `quantity`, `difficulty` |
| Flashcards | 4 | `instructions`, `quantity`, `difficulty` |
| Infographic | 7 | `orientation`, `detail`, `style`, `instructions`, `language` |
| Slide Deck | 8 | `format`, `length`, `instructions`, `language` |
| Data Table | 9 | `instructions`, `language` |
| Comic | 12 | `style`, `orientation`, `length`, `instructions`, `language` |

## Docker

```bash
docker build -t notebooklm .
docker run -v ~/.notebooklm:/root/.notebooklm notebooklm list --transport auto
```

## Agent Skill

Install the `/notecraft` skill for Claude Code or Codex:

```bash
npx notebooklm skill install              # Install for current user
npx notebooklm skill install --scope project  # Install for current project
npx notebooklm skill status               # Check install status
npx notebooklm skill uninstall            # Remove
```

After installing, use `/notecraft` in your agent to automate NotebookLM tasks.

## Troubleshooting

Run `npx notebooklm diagnose` and paste the output when [reporting issues](https://github.com/icebear0828/notebooklm-client/issues).

Common issues:
- **"No session available"** → Run `npx notebooklm export-session`
- **"Session expired"** → Tokens auto-refresh; if still fails, re-run `export-session`
- **Audio / Studio generation fails** → Check 5h/weekly usage limits with `npx notebooklm quota --transport auto` (or `getAccountInfo()`)
- **Connection timeout (China)** → Use `--proxy socks5://127.0.0.1:7890` or set `HTTPS_PROXY` env var
- **Audio download returns login page** → Re-run `npx notebooklm export-session` to refresh cookies

## License

MIT

---

<a id="中文"></a>

# notebooklm-client（中文文档）

Google [**Gemini Notebook**](https://notebook.google.com/)（原 NotebookLM）的独立 Node.js/TypeScript CLI 和编程库 —— 生成音频播客、报告、幻灯片、测验、视频、信息图、数据表、闪卡与漫画；查看实时 AI 算力额度；控制网页搜索开关；管理笔记本并进行 Gemini 4 推理与引用对话。

> **项目状态（低维护观望期）：**
> - Google 已将 **NotebookLM** 更名为 **Gemini Notebook**（主域名迁移至 `notebook.google.com`，`notebooklm.google.com` 301 重定向），并于 2026 年 12 月全面升级为 **Gemini 4 推理模型**。
> - 本项目定位为轻量化、无 Python 依赖的 Node.js/TypeScript 客户端（`import { NotebookClient }`），按需跟进关键协议变更与问题修复。
> - 如需全功能 Python CLI / MCP Server / Android gRPC 客户端，推荐使用 [`teng-lin/notebooklm-py`](https://github.com/teng-lin/notebooklm-py)。
> - Google 官方 [Gemini Notebook API](https://developers.google.com/notebook/docs) 目前处于早期 Public Preview（仅支持笔记本和来源管理，Chat 与 Studio 产物生成仍在官方 Roadmap 中），待官方 API 成熟后再评估演进方向。

## 环境要求

- **Node.js 20+**
- **Google Chrome** —— 仅首次登录需要
- 一个有 Gemini Notebook 访问权限的 Google 账号

## 安装

```bash
npm i notebooklm-client
```

或从源码安装：

```bash
git clone https://github.com/icebear0828/notebooklm-client.git && cd notebooklm-client
npm install
npm run build
```

## 快速开始

### 1. 登录（一次性）

```bash
npx notebooklm export-session
# 打开 Chrome → 登录 Google 账号 → 完成
```

### 2. 使用

```bash
# 列出笔记本
npx notebooklm list --transport auto

# 从 URL 生成音频播客
npx notebooklm audio --transport auto --url "https://zh.wikipedia.org/wiki/TypeScript" -o ./output -l zh

# 从话题生成音频播客（辩论格式，短篇）
npx notebooklm audio --transport auto --topic "量子计算" -o ./output --format debate --length short

# 生成报告（简报、学习指南、博客、自定义）
npx notebooklm report --transport auto --url "https://example.com/article" -o ./output --template study_guide

# 生成幻灯片
npx notebooklm slides --transport auto --url "https://example.com/article" -o ./output --instructions "突出要点"

# 生成测验
npx notebooklm quiz --transport auto --url "https://example.com/article" -o ./output --difficulty medium

# 生成闪卡
npx notebooklm flashcards --transport auto --url "https://example.com/article" -o ./output

# 生成视频概览
npx notebooklm video --transport auto --url "https://example.com/article" -o ./output --format explainer

# 生成信息图
npx notebooklm infographic --transport auto --url "https://example.com/article" -o ./output --style professional

# 生成数据表
npx notebooklm data-table --transport auto --url "https://example.com/article" -o ./output --instructions "按类别对比"

# 生成漫画（Nano Banana 3）
npx notebooklm comic --transport auto --url "https://example.com/article" -o ./output --style default --length one_page

# 分析内容
npx notebooklm analyze --transport auto --url "https://example.com/paper.pdf" --question "主要发现是什么？"

# 与笔记本对话（Gemini 4 推理 + 引用元数据）
npx notebooklm chat <notebook-id> --transport auto --question "帮我总结一下" --with-citations

# 开关网页搜索与查看已连接工具
npx notebooklm web-search <notebook-id> on --transport auto
npx notebooklm toolsets <notebook-id> --transport auto

# 查看 AI 算力额度（5h 滚动 / 7d 周剩余百分比 + 各功能单次预估消耗与可用次数表）
npx notebooklm quota --transport auto
npx notebooklm quota --transport auto --all

# 查看笔记本详情
npx notebooklm detail <notebook-id> --transport auto

# 向已有笔记本添加来源（文件 / URL / 文本）
npx notebooklm source add <notebook-id> --transport auto --file ./report.pdf
npx notebooklm source add <notebook-id> --transport auto --url https://example.com/doc.pdf
npx notebooklm source add <notebook-id> --transport auto --text "..." --title "我的笔记"

# 诊断问题
npx notebooklm diagnose
```

## CLI 参考

### 通用选项

```
  --transport <mode>       auto | browser（默认 browser）
  --home <dir>             配置目录（默认 ~/.notebooklm）
  --session-path <path>    自定义 session 文件路径
  --headless               无头模式（不显示浏览器窗口）
  --chrome-path <path>     Chrome 可执行文件路径
  --proxy <url>            代理地址（http/socks5/socks5h，或设置 HTTPS_PROXY 环境变量）
```

### 命令

| 命令 | 说明 |
|------|------|
| `export-session` | 通过浏览器登录并保存 session |
| `import-session <file\|json>` | 从文件或 JSON 字符串导入 session |
| `list` | 列出所有笔记本 |
| `detail <id>` | 显示笔记本标题和来源 |
| `source add <id>` | 向已有笔记本添加来源（`--file` / `--url` / `--text`） |
| `chat <id> --question "..."` | 与笔记本对话（支持 `--model`、`--with-citations`、`--source-ids`） |
| `models` | 列出服务端可用的对话模型选项（`--json`） |
| `quota` | 查看 5h 滚动与周 AI 算力额度（已用/剩余百分比 + 各功能消耗与可用次数表；`--all`、`--json`） |
| `toolsets <id>` | 列出笔记本的已连接应用与工具开关（含网页搜索；`--json`） |
| `web-search <id> <on\|off>` | 开关单个笔记本的网页搜索能力 |
| `audio` | 生成音频播客 |
| `report` | 生成报告（简报、学习指南、博客、自定义） |
| `video` | 生成视频概览 |
| `quiz` | 生成测验 |
| `flashcards` | 生成闪卡 |
| `infographic` | 生成信息图 |
| `slides` | 生成幻灯片 |
| `data-table` | 生成数据表 |
| `comic` | 生成漫画（Nano Banana 3） |
| `analyze` | 分析内容并回答问题 |
| `diagnose` | 生成诊断报告（用于提交 issue） |
| `skill install` | 安装 AI agent skill（Claude Code / Codex） |

### 素材选项（所有生成命令共用）

```
  --url <url>              素材 URL
  --text <text>            素材文本内容
  --file <path>            本地文件（pdf, txt, md, docx, csv, pptx, epub, mp3, wav 等）
  --topic <topic>          研究话题（网页搜索）
  --research-mode <mode>   fast 或 deep（默认 fast）
```

### `chat` 选项

```
  --question <q>           提问内容（必填）
  --source-ids <ids>       逗号分隔的来源 ID（默认全部来源）
  --model <name>           指定 `notebooklm models` 返回的模型名称（默认服务端自动路由）
  --with-citations         以 JSON 输出回答正文、Gemini 4 思考链与逐条引用元数据
```

### `quota` 选项

```
  --all                    显示全部 34 个原始 action 码（包含未命名的内部操作）
  --json                   输出原始 QuotaSummary JSON
```

### `audio` 选项

```
  -o, --output <dir>       输出目录（必填）
  -l, --language <lang>    音频语言（默认 en）
  --instructions <text>    自定义生成指令
  --custom-prompt <prompt> --instructions 别名
  --format <fmt>           deep_dive | brief | critique | debate
  --length <len>           short | default | long
  --keep-notebook          完成后保留笔记本
```

### `report` 选项

```
  -o, --output <dir>       输出目录（必填）
  --template <t>           briefing_doc | study_guide | blog_post | custom（默认 briefing_doc）
  --instructions <text>    自定义指令（追加到模板，或 custom 时为完整提示词）
  -l, --language <lang>    输出语言（默认 en）
```

### `video` 选项

```
  -o, --output <dir>       输出目录（必填）
  --format <fmt>           explainer | brief | cinematic | short | whiteboard_animation
  --style <s>              auto | classic | whiteboard | kawaii | anime | watercolor | retro_print
  --instructions <text>    自定义指令
  -l, --language <lang>    输出语言（默认 en）
```

### `quiz` / `flashcards` 选项

```
  -o, --output <dir>       输出目录（必填）
  --instructions <text>    自定义指令
  --quantity <q>           fewer | standard
  --difficulty <d>         easy | medium | hard
```

### `infographic` 选项

```
  -o, --output <dir>       输出目录（必填）
  --instructions <text>    自定义指令
  --orientation <o>        landscape | portrait | square
  --detail <d>             concise | standard | detailed
  --style <s>              auto | sketch_note | professional | bento_grid | editorial | instructional | bricks | clay | anime | kawaii | scientific
  -l, --language <lang>    输出语言（默认 en）
```

### `slides` 选项

```
  -o, --output <dir>       输出目录（必填）
  --instructions <text>    自定义指令
  --format <fmt>           detailed | presenter
  --length <len>           default | short
  -l, --language <lang>    输出语言（默认 en）
```

### `data-table` 选项

```
  -o, --output <dir>       输出目录（必填）
  --instructions <text>    自定义指令（描述期望的表格结构）
  -l, --language <lang>    输出语言（默认 en）
```

### `comic` 选项

```
  -o, --output <dir>       输出目录（必填）
  --instructions <text>    自定义指令/漫画主题
  --style <s>              default | watercolor | kawaii | fantasy
  --orientation <o>        landscape | portrait
  --length <len>           one_page | medium | long
  -l, --language <lang>    输出语言（默认 en）
```

## 多账号

不同 Google 账号使用不同配置目录：

```bash
# 默认账号
npx notebooklm list --transport auto

# 工作账号
npx notebooklm --home ~/.notebooklm-work list --transport auto

# 或通过环境变量
NOTEBOOKLM_HOME=~/.notebooklm-work npx notebooklm list --transport auto
```

## 编程 API

```typescript
import { NotebookClient } from 'notebooklm-client';

const client = new NotebookClient();
await client.connect({ transport: 'auto' });

// 列出笔记本
const notebooks = await client.listNotebooks();

// 创建笔记本并添加来源
const { notebookId } = await client.createNotebook();
await client.addUrlSource(notebookId, 'https://example.com');
await client.addTextSource(notebookId, '标题', '内容...');

// 对话
const detail = await client.getNotebookDetail(notebookId);
const { text } = await client.sendChat(notebookId, '帮我总结', detail.sources.map(s => s.id));

// 生成产物（带类型化选项）
const sourceIds = detail.sources.map(s => s.id);

await client.generateArtifact(notebookId, sourceIds, {
  type: 'audio', format: 'debate', length: 'short', instructions: '关注要点',
});

await client.generateArtifact(notebookId, sourceIds, {
  type: 'report', template: 'study_guide', instructions: '包含图表',
});

await client.generateArtifact(notebookId, sourceIds, {
  type: 'slide_deck', format: 'presenter', length: 'short',
});

await client.disconnect();
```

### 完整 API

```typescript
// 生命周期
await client.connect(options)
await client.disconnect()
await client.exportSession(path?)
client.getTransportMode()

// 笔记本
await client.listNotebooks()                          // → NotebookInfo[]
await client.createNotebook()                         // → { notebookId, threadId }
await client.getNotebookDetail(notebookId)            // → { title, sources }
await client.deleteNotebook(notebookId)

// 来源
await client.addUrlSource(notebookId, url)            // → { sourceId, title }
await client.addTextSource(notebookId, title, text)   // → { sourceId, title }
await client.addFileSource(notebookId, filePath)       // → { sourceId }
await client.createWebSearch(notebookId, query, mode) // → { researchId }
await client.getSourceSummary(sourceId)               // → { summary }
await client.deleteSource(sourceId)

// 对话（Gemini 4 推理 + 引用）
await client.sendChat(notebookId, message, sourceIds, options?)            // → { text, thinking?, threadId }
await client.sendChatWithCitations(notebookId, message, sourceIds, opts?)  // → { text, thinking?, citations, threadId }
await client.listChatThreads(notebookId)                                   // → string[]（首条是默认 thread）
await client.deleteChatThread(threadId)

// 模型、实时额度与工具开关（网页搜索 / 已连接应用）
await client.listModelOptions()                                            // → { models, defaultModel }
await client.getQuotaSummary()                                             // → QuotaSummary（5h/周剩余 + 单次消耗）
await client.listNotebookToolsets(notebookId)                              // → ToolsetPreference[]
await client.setNotebookToolsetEnabled(notebookId, toolsetId, enabled)     // → ToolsetPreference
await client.setNotebookWebSearch(notebookId, enabled)                     // → ToolsetPreference
await client.listToolsetPreferences()                                      // → ToolsetPreference[]

// Studio（动态 —— 始终从服务端获取类型）
await client.getStudioConfig(notebookId)              // → StudioConfig
await client.getAccountInfo()                         // → AccountInfo

// 产物（底层）
await client.generateArtifact(notebookId, sourceIds, options)
await client.getArtifacts(notebookId)                 // → ArtifactInfo[]
await client.getInteractiveHtml(artifactId)           // → string (HTML)
await client.downloadAudio(downloadUrl, outputDir)    // → filePath
await client.deleteArtifact(artifactId)

// 高级工作流（创建笔记本 → 添加来源 → 生成 → 下载）
await client.runAudioOverview(options, onProgress?)   // → { audioPath, notebookUrl }
await client.runReport(options, onProgress?)          // → { htmlPath, notebookUrl }
await client.runVideo(options, onProgress?)           // → { videoUrl, notebookUrl }
await client.runQuiz(options, onProgress?)            // → { htmlPath, notebookUrl }
await client.runFlashcards(options, onProgress?)      // → { htmlPath, notebookUrl }
await client.runInfographic(options, onProgress?)     // → { htmlPath, notebookUrl }
await client.runSlideDeck(options, onProgress?)       // → { htmlPath, notebookUrl }
await client.runDataTable(options, onProgress?)       // → { htmlPath, notebookUrl }
await client.runComic(options, onProgress?)           // → { pdfPath?, panelPaths, notebookUrl }
await client.runAnalyze(options, onProgress?)         // → { answer, notebookUrl }
```

### 产物类型和选项

| 类型 | 代码 | 选项 |
|------|------|------|
| 音频 | 1 | `format`, `length`, `instructions`, `language` |
| 报告 | 2 | `template`, `instructions`, `language` |
| 视频 | 3 | `format`, `style`, `instructions`, `language` |
| 测验 | 4 | `instructions`, `quantity`, `difficulty` |
| 闪卡 | 4 | `instructions`, `quantity`, `difficulty` |
| 信息图 | 7 | `orientation`, `detail`, `style`, `instructions`, `language` |
| 幻灯片 | 8 | `format`, `length`, `instructions`, `language` |
| 数据表 | 9 | `instructions`, `language` |
| 漫画 | 12 | `style`, `orientation`, `length`, `instructions`, `language` |

## Docker

```bash
docker build -t notebooklm .
docker run -v ~/.notebooklm:/root/.notebooklm notebooklm list --transport auto
```

## Agent Skill

安装 `/notecraft` skill 到 Claude Code 或 Codex：

```bash
npx notebooklm skill install              # 安装到当前用户
npx notebooklm skill install --scope project  # 安装到当前项目
npx notebooklm skill status               # 查看安装状态
npx notebooklm skill uninstall            # 卸载
```

安装后在 agent 中使用 `/notecraft` 即可自动化 NotebookLM 操作。

## 故障排除

运行 `npx notebooklm diagnose`，将输出贴到 [issue](https://github.com/icebear0828/notebooklm-client/issues) 中。

常见问题：
- **"No session available"** → 运行 `npx notebooklm export-session`
- **"Session expired"** → Token 会自动刷新；如果仍然失败，重新运行 `export-session`
- **音频 / Studio 生成失败** → 运行 `npx notebooklm quota --transport auto`（或 `getAccountInfo()`）检查 5h/周算力额度与账号限额
- **连接超时（中国用户）** → 使用 `--proxy socks5://127.0.0.1:7890` 或设置 `HTTPS_PROXY` 环境变量
- **下载音频拿到登录页** → 重新运行 `npx notebooklm export-session` 刷新 cookies

## 许可证

MIT

---

## Changelog / 更新日志

### Unreleased (2026-12-10)

- **Gemini Notebook (`notebook.google.com`) & Gemini 4 migration**: updated all endpoints to `notebook.google.com`, fixed `refreshTokens` redirect/proxy multi-header parsing (`HTTP 200 Connection established` + 301/302) and domain-scoped `cookieJar` preservation, and added automatic retry on transient `curl: (35)` TLS handshake errors
- **Gemini 4 chat protocol**: updated `GenerateFreeFormStreamed` payload (`origin=1`, `questionId` UUID, `modelOption`), extracted Gemini 4 `thinking` chains without letting thought-only chunks overwrite answers, and parsed Web & KnowledgeOrigin citations
- **Usage quota (`quota` / `getQuotaSummary`)**: implemented `ListQuotaSummary` (`EylDcb`) with exact 5h rolling & 7d weekly used/remaining percentages, per-feature estimated cost %, remaining runs, and `--all` / `--json` CLI formatting
- **Web search toggle & Connected Apps (`toolsets`, `web-search`)**: implemented `ToolManagementService` (`EEr8Nb`, `wT2zQ`, `WW9MQ`) with locale-safe Web search matching via `iconUrl`
- **Model options & new Studio formats**: added `models` (`EnujNd`), Comics artifact generation (`comic`, type 12 / Nano Banana 3), 11 Infographic styles, and 5 Video formats (`short`, `whiteboard_animation`)

---

- **Gemini Notebook (`notebook.google.com`) 与 Gemini 4 适配**：全量迁移主域名至 `notebook.google.com`，修复 `refreshTokens` 代理隧道+重定向多段响应头解析与域名作用域 `cookieJar` 保留，并在 `CurlTransport`/`session-store` 中增加 `curl: (35)` 瞬态 TLS 握手重试
- **Gemini 4 对话协议**：适配 `GenerateFreeFormStreamed` 新字段（`origin=1`、`questionId`、`modelOption`），支持提取 Gemini 4 思考链（避免纯思考帧覆盖正文）与 Web / KnowledgeOrigin 引用
- **AI 算力额度查询（`quota` / `getQuotaSummary`）**：对接 `ListQuotaSummary`（`EylDcb`），准确解析 5 小时滚动窗口与周窗口的已用/剩余百分比、23 项已知操作的单次消耗成本与预计可用次数表（支持 `--all`、`--json`）
- **网页搜索开关与已连接工具（`toolsets`、`web-search`）**：对接 `ToolManagementService`（`EEr8Nb`、`wT2zQ`、`WW9MQ`），通过 `iconUrl` 兼容本地化名称的网页搜索切换
- **模型列表与新 Studio 产物**：新增 `models`（`EnujNd`）、漫画生成（`comic`，类型 12 / Nano Banana 3）、11 种信息图风格与 5 种视频格式（新增 `short`、`whiteboard_animation`）

### v0.3.0 (2026-12-09)

- All Studio artifact types: report, video, quiz, flashcards, infographic, slides, and data table with per-type payload builders, custom instructions, and type-specific content extraction/downloads
- Audio format (`deep_dive`/`brief`/`critique`/`debate`) and length (`short`/`default`/`long`) options
- Local file upload via Scotty protocol (`addFileSource`), plus `source add` and `delete` CLI subcommands
- Chat improvements: per-citation metadata (`--with-citations`), default notebook thread routing, 300s chat-stream timeout for large source sets, and explicit exit codes (2/3) on empty sources or empty API responses
- Session & transport reliability: `RotateCookies` auto-recovery, curl-impersonate session refresh, cookie-file passing, `tlsclientwrapper` v1.4+ support, and synced upstream RPC IDs
- Actionable CDN download HTML diagnostics (category classification, one-time stderr snippet, and `<NOTEBOOKLM_HOME>/diagnostics/` dump)
- Refactored modular client architecture and dynamic CLI version reading

---

- 全部 Studio 产物类型：报告、视频、测验、闪卡、信息图、幻灯片、数据表，按类型构建 RPC payload、支持自定义指令及对应格式的内容提取与下载
- 音频支持格式（`deep_dive`/`brief`/`critique`/`debate`）与时长（`short`/`default`/`long`）选项
- 支持通过 Scotty 协议上传本地文件（`addFileSource`），新增 `source add` 与 `delete` CLI 子命令
- 对话体验改进：支持逐条引用元数据（`--with-citations`）、默认对话线程路由、大素材集 300 秒流式超时，以及空来源/空回复时明确的非零退出码（2/3）
- Session 与传输稳定性：`RotateCookies` 自动续期、curl-impersonate session 刷新、cookie 文件传参、`tlsclientwrapper` v1.4+ 适配及上游 RPC ID 同步
- CDN 下载 HTML 诊断增强：按错误类型分类、首次命中输出前 500 字符预览，失败时完整转储至 `<NOTEBOOKLM_HOME>/diagnostics/`
- 模块化重构客户端结构，CLI 版本号改为动态读取 `package.json`

### v0.2.0 (2026-03-16)

- `--transport auto` mode with automatic best-engine selection
- Auto-installed optimized HTTP engine on `npm install`
- Dynamic studio config: `getStudioConfig()` fetches available types from server
- Account API: `getAccountInfo()` returns plan type, notebook/source limits
- Multi-account support: `--home` flag and `NOTEBOOKLM_HOME` env var
- `diagnose` command for troubleshooting
- Docker support (amd64/arm64)

---

- `--transport auto` 模式，自动选择最佳引擎
- `npm install` 时自动安装优化 HTTP 引擎
- 动态 Studio 配置：`getStudioConfig()` 从服务端获取可用类型
- 账号 API：`getAccountInfo()` 返回计划类型、笔记本/来源限额
- 多账号支持：`--home` 参数和 `NOTEBOOKLM_HOME` 环境变量
- `diagnose` 诊断命令
- Docker 支持（amd64/arm64）

### v0.1.0 (2026-03-16)

- Full NotebookLM API: notebooks, sources, chat, audio generation
- Browser and headless modes
- Session persistence with auto token refresh
- CLI with all core commands

---

- 完整 NotebookLM API：笔记本、来源、对话、音频生成
- 浏览器和无头模式
- Session 持久化 + token 自动刷新
- CLI 包含所有核心命令

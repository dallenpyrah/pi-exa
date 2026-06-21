import exaExtension from "../src/pi/extension.ts"

interface Handler {
  (event: unknown, ctx: unknown): Promise<unknown> | unknown
}

interface RegisteredTool {
  name: string
  label: string
  description: string
  promptSnippet?: string
  execute: (id: string, params: unknown, signal?: AbortSignal) => Promise<unknown>
}

const handlers = new Map<string, Handler>()
const tools = new Map<string, RegisteredTool>()
const notes: Array<string> = []

const pi = {
  on: (event: string, handler: Handler) => handlers.set(event, handler),
  registerTool: (tool: RegisteredTool) => tools.set(tool.name, tool),
  registerCommand: () => {},
  sendMessage: () => {},
  sendUserMessage: () => {}
}

const ctx = {
  cwd: process.cwd(),
  hasUI: true,
  isProjectTrusted: () => true,
  ui: {
    notify: (message: string) => notes.push(message)
  }
}

const main = async () => {
  exaExtension(pi as never)
  console.log("registered tools:", [...tools.keys()].join(", "))
  if (tools.size !== 10) throw new Error(`expected 10 tools, got ${tools.size}`)

  const start = handlers.get("session_start")
  if (!start) throw new Error("no session_start handler")
  await start({ reason: "startup" }, ctx)
  console.log("session_start notes:", JSON.stringify(notes))

  const search = tools.get("exa_search")
  if (!search) throw new Error("expected exa_search tool")

  const result = (await search.execute("call-1", {
    query: "what is the Exa Agent API and how does effort pricing work",
    numResults: 3
  })) as { content: Array<{ text: string }>; details: Record<string, unknown> }

  if (result.details.enabled === false) {
    console.log("\n=== disabled-path result (no EXA_API_KEY found) ===")
    console.log(result.content[0]?.text)
    console.log("\nSMOKE OK (offline: disabled-path verified; set EXA_API_KEY for a live call)")
    return
  }
  console.log("\n=== exa_search result ===")
  console.log(result.content[0]?.text?.slice(0, 800))
  console.log("details:", JSON.stringify(result.details))

  const answer = tools.get("exa_answer")
  if (answer) {
    const a = (await answer.execute("call-2", { query: "Who founded Exa?" })) as {
      content: Array<{ text: string }>
    }
    console.log("\n=== exa_answer result ===")
    console.log(a.content[0]?.text?.slice(0, 400))
  }

  const shutdown = handlers.get("session_shutdown")
  if (shutdown) await shutdown({ reason: "quit" }, ctx)

  if ((result.details.results as number) < 1) throw new Error("expected at least one search result")
  console.log("\nSMOKE OK (live)")
}

await main()

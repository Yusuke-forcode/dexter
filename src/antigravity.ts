#!/usr/bin/env bun
import { config } from 'dotenv';
import { Agent } from './agent/agent.js';

// Load environment variables
config({ quiet: true });

async function main() {
  const query = process.argv[2];

  if (!query) {
    console.error('Error: Please provide a query as the first argument.');
    console.error('Usage: bun run src/antigravity.ts "Your financial question here"');
    process.exit(1);
  }

  // Ensure necessary API keys are present (basic check)
  if (!process.env.OPENAI_API_KEY) {
    console.error('Error: OPENAI_API_KEY is not set in your environment or .env file.');
    process.exit(1);
  }

  try {
    // Write progress/thinking to stderr so it doesn't pollute the final answer on stdout
    process.stderr.write(`Initializing Dexter Agent...\n`);

    // Create the agent instance (uses default model, e.g., gpt-5.4, can be overridden via config)
    const agent = await Agent.create({
      // We don't want the agent blocking on user approval when called by an AI
      // So we pre-approve the session for tools that would normally require it.
      // Alternatively, the AI could just pass 'deny' to keep it safe.
      // We will deny file write operations by default in this headless mode.
      requestToolApproval: async () => 'deny',
      memoryEnabled: false, // Keep it stateless for the IDE agent
    });

    process.stderr.write(`Processing query: "${query}"\n\n`);

    // Run the agent loop
    for await (const event of agent.run(query)) {
      switch (event.type) {
        case 'thinking':
          // Log thinking process to stderr
          process.stderr.write(`[Thinking] ${event.message}\n`);
          break;
        case 'tool_start':
          process.stderr.write(`[Tool Start] ${event.tool}\n`);
          break;
        case 'tool_progress':
          process.stderr.write(`[Tool Progress] ${event.message}\n`);
          break;
        case 'tool_end':
          process.stderr.write(`[Tool End] ${event.tool} (Duration: ${event.duration}ms)\n`);
          break;
        case 'tool_error':
          process.stderr.write(`[Tool Error] ${event.tool}: ${event.error}\n`);
          break;
        case 'done':
          // The final answer goes to stdout for the calling AI to read
          process.stderr.write(`\n[Finished in ${event.totalTime}ms. Iterations: ${event.iterations}]\n`);
          process.stderr.write(`================ Final Answer ================\n`);
          process.stdout.write(event.answer + '\n');
          break;
      }
    }
  } catch (error) {
    console.error('\nFatal Error:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();

// The one prompt Labcoat asks people to hand to a coding agent: a single
// sentence that points the agent at the onboarding procedure, served at
// https://labcoat.sh/agent-onboarding/SKILL.md. Every place that shows or
// serves the prompt reads this module, and the build fails if the copies in
// the README and the docs drift from it (scripts/verify-build.mjs).
import source from './agent-prompt.txt?raw';

export const agentPrompt = source.trim();

/** The prompt split around its URLs, so the page can link the file it names. */
export const agentPromptParts = agentPrompt
  .split(/(https:\/\/\S+[^\s.,;:])/)
  .filter(Boolean)
  .map((text) => ({ text, url: text.startsWith('https://') ? text : undefined }));

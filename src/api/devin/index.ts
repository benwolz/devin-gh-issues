import type { DevinSession, PlanningStructuredOutput, ExecutionStructuredOutput } from './types'
import type { GitHubIssue } from '../github/types'

// Use proxy in development, direct API in production
const DEVIN_API_BASE_URL = import.meta.env.DEV ? '/api/devin' : 'https://api.devin.ai/v1'

function getApiKey(): string {
  const key = (process.env.DEVIN_API_KEY || import.meta.env.VITE_DEVIN_API_KEY) as string
  if (!key) {
    throw new Error('DEVIN_API_KEY or VITE_DEVIN_API_KEY environment variable is not set')
  }
  return key
}

/**
 * Creates a new Devin session with the given prompt
 */
export async function createSession(prompt: string): Promise<DevinSession> {
  try {
    const apiKey = getApiKey()
    const response = await fetch(`${DEVIN_API_BASE_URL}/sessions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(`Failed to create session: ${response.statusText} - ${JSON.stringify(errorData)}`)
    }

    const data = await response.json()
    console.log('[Devin API] createSession response:', data)
    
    // Try to find the session ID in various possible fields
    const sessionId = data.id || data.session_id || data.sessionId || (data.data && data.data.id)
    
    if (!sessionId) {
      console.error('[Devin API] Session response missing id field. Available fields:', Object.keys(data))
      throw new Error(`Session response missing id field. Response: ${JSON.stringify(data)}`)
    }
    
    // Ensure the returned object has an id field
    return {
      ...data,
      id: sessionId,
    }
  } catch (error) {
    console.error('[Devin API] Error creating session:', error)
    throw error
  }
}

/**
 * Sends a message to an existing Devin session
 */
export async function sendMessageToSession(sessionId: string, message: string): Promise<DevinSession> {
  try {
    const apiKey = getApiKey()
    const response = await fetch(`${DEVIN_API_BASE_URL}/sessions/${sessionId}/message`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(`Failed to send message to session: ${response.statusText} - ${JSON.stringify(errorData)}`)
    }

    const data = await response.json()
    console.log('[Devin API] sendMessageToSession response:', data)
    return data
  } catch (error) {
    console.error('[Devin API] Error sending message to session:', error)
    throw error
  }
}

/**
 * Gets the details of a Devin session
 */
export async function getSessionDetails(sessionId: string): Promise<DevinSession> {
  try {
    const apiKey = getApiKey()
    const response = await fetch(`${DEVIN_API_BASE_URL}/sessions/${sessionId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(`Failed to get session details: ${response.statusText} - ${JSON.stringify(errorData)}`)
    }

    return await response.json()
  } catch (error) {
    console.error('[Devin API] Error getting session details:', error)
    throw error
  }
}

/**
 * Polls a session until it completes based on structured output
 */
export async function pollSessionUntilComplete(
  sessionId: string,
  sessionType: 'planning' | 'execution' = 'execution',
  maxAttempts: number = 100,
  intervalMs: number = 15000
): Promise<DevinSession> {
  const checkCompletion = (structuredOutput: unknown, type: 'planning' | 'execution'): boolean => {
    if (!structuredOutput || typeof structuredOutput !== 'object') return false

    const output = structuredOutput as Record<string, unknown>

    switch (type) {
      case 'planning': {
        const planning = output as unknown as PlanningStructuredOutput
        return (
          typeof planning.root_cause === 'string' &&
          planning.root_cause.trim().length > 0 &&
          typeof planning.proposed_solution === 'string' &&
          planning.proposed_solution.trim().length > 0 &&
          typeof planning.implementation_details === 'string' &&
          planning.implementation_details.trim().length > 0 &&
          typeof planning.confidence_score === 'number' &&
          planning.confidence_score >= 0
        )
      }
      case 'execution': {
        const execution = output as unknown as ExecutionStructuredOutput
        return (
          typeof execution.pr_url === 'string' &&
          execution.pr_url.trim().length > 0
        )
      }
      default:
        return false
    }
  }

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const session = await getSessionDetails(sessionId)
    const structuredOutput = session.structured_output || {}
    const structuredOutputComplete = checkCompletion(structuredOutput, sessionType)
    const statusEnum = session.status_enum || session.status

    console.log(`[Devin API] Polling ${sessionType} session ${sessionId}, attempt ${attempt + 1}/${maxAttempts}`)
    console.log(`[Devin API] Structured output:`, JSON.stringify(structuredOutput, null, 2))
    console.log(`[Devin API] Status enum: ${statusEnum}`)
    console.log(`[Devin API] Structured output complete: ${structuredOutputComplete}`)

    // For planning sessions, we need both structured output complete AND status_enum === 'blocked'
    if (sessionType === 'planning') {
      const isComplete = structuredOutputComplete && statusEnum === 'blocked'
      if (isComplete) {
        console.log(`[Devin API] Planning session complete - structured output ready and status is blocked`)
        return session
      }
    } else {
      // For execution, check if pull_request.url exists
      const pullRequestUrl = session.pull_request?.url
      const hasPullRequest = pullRequestUrl && 
        typeof pullRequestUrl === 'string' && 
        pullRequestUrl.trim().length > 0
      
      if (hasPullRequest) {
        console.log(`[Devin API] Execution session complete - pull request URL found: ${pullRequestUrl}`)
        return session
      }
    }

    // Also check for failed status as a fallback
    if (session.status === 'failed' || statusEnum === 'failed') {
      console.log(`[Devin API] Session failed`)
      return session
    }

    // Wait before next poll
    await new Promise(resolve => setTimeout(resolve, intervalMs))
  }

  throw new Error(`Session ${sessionId} did not complete within ${maxAttempts * intervalMs / 1000} seconds`)
}

/**
 * Generates a planning prompt from a GitHub issue
 */
export function generatePlanningPrompt(issue: GitHubIssue): string {
  return `Analyze this GitHub issue and create a detailed plan to solve it. Please update the structured output immediately whenever you complete your analysis, make progress on execution, or complete tasks.

Issue Title: ${issue.title}
Issue Body: ${issue.body || 'No description provided'}

PHASE 1 - ANALYSIS & PLANNING:
Please provide a comprehensive analysis:
1. Root Cause: Analyze and identify the root cause of the issue. You can use markdown formatting.
2. Proposed Solution: Describe your proposed solution to fix the issue. You can use markdown formatting.
3. Implementation Details: Provide detailed implementation details including what needs to be changed, how to implement it, and any considerations. You can use markdown formatting.
4. Confidence Score: Provide a confidence score from 0-100 indicating how confident you are that your solution will work.

Please track your progress in this structured output format:
{
  "root_cause": "",
  "proposed_solution": "",
  "implementation_details": "",
  "confidence_score": 0
}`
}

/**
 * Generates an execution prompt from a GitHub issue and action plan
 */
export function generateExecutionPrompt(issue: GitHubIssue, actionPlan: DevinSession): string {
  const planText = actionPlan.messages?.map(m => m.content).join('\n') || JSON.stringify(actionPlan)
  const planStructuredOutput = actionPlan.structured_output ? JSON.stringify(actionPlan.structured_output, null, 2) : 'Not available'

  return `Execute the following action plan to solve this GitHub issue.
Please update the structured output immediately whenever you complete a requirement, create new files, identify review items, change testing status, or complete a step.

Issue Title: ${issue.title}
Issue Body: ${issue.body || 'No description provided'}

Action Plan:
${planText}

Previous Planning Structured Output:
${planStructuredOutput}

Please:
1. Execute the proposed solution
2. Make any necessary code changes
3. Test your changes
4. Create a pull request for your changes
5. Provide a summary of what was done and include the PR URL

If you encounter any issues or need clarification, please note them in your response.`
}

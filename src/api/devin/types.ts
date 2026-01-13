export interface PlanningStructuredOutput {
  root_cause: string
  proposed_solution: string
  implementation_details: string
  confidence_score: number
}

export interface ExecutionStructuredOutput {
  pr_url: string
}

export interface DevinSession {
  id: string
  status: string
  status_enum?: string
  structured_output?: PlanningStructuredOutput | ExecutionStructuredOutput | Record<string, unknown>
  pull_request?: {
    url?: string
  }
  messages?: Array<{
    content: string
    role?: string
  }>
}


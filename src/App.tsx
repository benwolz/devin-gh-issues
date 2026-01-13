import { useState, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import { fetchOpenIssues } from './api/github'
import type { GitHubIssue } from './api/github/types'
import { createSession, pollSessionUntilComplete, generatePlanningPrompt, generateExecutionPrompt, sendMessageToSession } from './api/devin'
import type { DevinSession } from './api/devin/types'
import type { PlanningStructuredOutput } from './api/devin/types'
import './App.css'

interface DevinSessionState {
  planningSessionId: string | null
  planningStatus: 'idle' | 'creating' | 'polling' | 'complete' | 'error'
  executionSessionId: string | null
  executionStatus: 'idle' | 'creating' | 'polling' | 'complete' | 'error'
  plan: DevinSession | null
  prUrl: string | null
  error: string | null
}

function App() {
  const [issues, setIssues] = useState<GitHubIssue[]>([])
  const [selectedIssue, setSelectedIssue] = useState<GitHubIssue | null>(null)
  const [isBodyCollapsed, setIsBodyCollapsed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [devinSessions, setDevinSessions] = useState<Map<number, DevinSessionState>>(new Map())
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false)

  // Get repo name from environment variable
  const getRepoName = (): string => {
    const repo = (process.env.GITHUB_REPO || import.meta.env.VITE_GITHUB_REPO) as string
    return repo || 'No repo configured'
  }

  useEffect(() => {
    fetchIssues()
  }, [])

  const fetchIssues = async () => {
    try {
      setLoading(true)
      setError(null)
      const issues = await fetchOpenIssues()
      setIssues(issues)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch issues')
    } finally {
      setLoading(false)
    }
  }

  const getDevinSessionState = (issueNumber: number): DevinSessionState => {
    return devinSessions.get(issueNumber) || {
      planningSessionId: null,
      planningStatus: 'idle',
      executionSessionId: null,
      executionStatus: 'idle',
      plan: null,
      prUrl: null,
      error: null,
    }
  }

  const updateDevinSessionState = (issueNumber: number, updates: Partial<DevinSessionState>) => {
    setDevinSessions(new Map(devinSessions.set(issueNumber, {
      ...getDevinSessionState(issueNumber),
      ...updates,
    })))
  }

  const handleCreatePlan = async () => {
    if (!selectedIssue) return

    const issueNumber = selectedIssue.number
    updateDevinSessionState(issueNumber, { planningStatus: 'creating', error: null })

    try {
      const prompt = generatePlanningPrompt(selectedIssue)
      const session = await createSession(prompt)
      
      console.log('[App] Created session:', session)
      
      if (!session.id) {
        throw new Error('Session created but missing id field')
      }
      
      updateDevinSessionState(issueNumber, {
        planningSessionId: session.id,
        planningStatus: 'polling',
      })

      // Poll until complete
      const completedSession = await pollSessionUntilComplete(session.id, 'planning')
      
      updateDevinSessionState(issueNumber, {
        planningStatus: 'complete',
        plan: completedSession,
      })
    } catch (err) {
      updateDevinSessionState(issueNumber, {
        planningStatus: 'error',
        error: err instanceof Error ? err.message : 'Failed to create plan',
      })
    }
  }

  const handleExecutePlan = async () => {
    if (!selectedIssue) return

    const issueNumber = selectedIssue.number
    const sessionState = getDevinSessionState(issueNumber)
    if (!sessionState.plan || !sessionState.planningSessionId) return

    setIsPlanModalOpen(false)
    updateDevinSessionState(issueNumber, { executionStatus: 'creating', error: null })

    try {
      const prompt = generateExecutionPrompt(selectedIssue, sessionState.plan)
      // Send message to existing session instead of creating a new one
      await sendMessageToSession(sessionState.planningSessionId, prompt)
      
      updateDevinSessionState(issueNumber, {
        executionSessionId: sessionState.planningSessionId, // Use same session ID
        executionStatus: 'polling',
      })

      // Poll until complete using the same session ID
      const completedSession = await pollSessionUntilComplete(sessionState.planningSessionId, 'execution')
      
      // Get PR URL from pull_request.url property
      const prUrl = completedSession.pull_request?.url || null

      updateDevinSessionState(issueNumber, {
        executionStatus: 'complete',
        prUrl,
      })
    } catch (err) {
      updateDevinSessionState(issueNumber, {
        executionStatus: 'error',
        error: err instanceof Error ? err.message : 'Failed to execute plan',
      })
    }
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-800">GitHub Issues</h1>
          <p className="text-sm text-gray-600 mt-1">{getRepoName()}</p>
          {loading && <p className="text-sm text-gray-500 mt-1">Loading...</p>}
          {error && <p className="text-sm text-red-500 mt-1">{error}</p>}
        </div>
        <div className="flex-1 overflow-y-auto">
          {issues.length === 0 && !loading && !error && (
            <div className="p-4 text-gray-500 text-sm">No open issues found</div>
          )}
          {issues.map((issue) => (
            <button
              key={issue.number}
              onClick={() => {
                setSelectedIssue(issue)
                setIsBodyCollapsed(false) // Reset collapse state when selecting new issue
              }}
              className={`w-full text-left p-4 border-b border-gray-100 transition-colors ${
                selectedIssue?.number === issue.number 
                  ? 'bg-blue-50 border-l-4 border-l-blue-500' 
                  : 'bg-white hover:bg-gray-50'
              }`}
            >
              <div className="font-semibold text-gray-800 text-sm mb-1 line-clamp-2">
                #{issue.number} {issue.title}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto bg-white">
        {selectedIssue ? (
          <div className="max-w-4xl mx-auto p-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-6">
              {selectedIssue.title}
            </h1>
            
            {/* Collapsible Card */}
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
              {/* Card Header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-200">
                <div className="flex items-center gap-4 text-sm text-gray-600">
                  <span className="font-semibold text-gray-900">#{selectedIssue.number}</span>
                  <span>•</span>
                  <span>
                    Opened {new Date(selectedIssue.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric'
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {(() => {
                    const sessionState = getDevinSessionState(selectedIssue.number)
                    const isPlanningLoading = sessionState.planningStatus === 'creating' || sessionState.planningStatus === 'polling'
                    const isExecutionLoading = sessionState.executionStatus === 'creating' || sessionState.executionStatus === 'polling'
                    const isLoading = isPlanningLoading || isExecutionLoading

                    // Show View PR button if execution is complete and PR URL exists
                    if (sessionState.executionStatus === 'complete' && sessionState.prUrl) {
                      return (
                        <a
                          href={sessionState.prUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                        >
                          <span className="text-white">View PR</span>
                          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      )
                    }

                    // Show View and Execute Plan button if planning is complete (and not executing)
                    if (sessionState.planningStatus === 'complete' && sessionState.executionStatus !== 'complete') {
                      return (
                        <button
                          onClick={() => setIsPlanModalOpen(true)}
                          disabled={isLoading}
                          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isExecutionLoading ? (
                            <>
                              <svg className="animate-spin h-4 w-4 inline-block mr-2" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              Executing...
                            </>
                          ) : (
                            'View and Execute Plan'
                          )}
                        </button>
                      )
                    }

                    // Show Create Plan button (default state)
                    return (
                      <button
                        onClick={handleCreatePlan}
                        disabled={isLoading}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isLoading && (
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                        )}
                        <span>Create Plan</span>
                      </button>
                    )
                  })()}
                  <button
                    onClick={() => setIsBodyCollapsed(!isBodyCollapsed)}
                    className="p-2 hover:bg-gray-100 rounded transition-colors"
                    aria-label={isBodyCollapsed ? 'Expand' : 'Collapse'}
                  >
                    <svg
                      className={`w-5 h-5 text-gray-600 transition-transform ${isBodyCollapsed ? '' : 'rotate-180'}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
        </button>
                </div>
              </div>
              
              {/* Card Body */}
              {!isBodyCollapsed && (
                <div className="p-6">
                  <div className="prose prose-lg max-w-none">
                    <ReactMarkdown>{selectedIssue.body || '*No description provided*'}</ReactMarkdown>
                  </div>
                </div>
              )}

              {/* Error Display */}
              {(() => {
                const sessionState = getDevinSessionState(selectedIssue.number)
                if (sessionState.error) {
                  return (
                    <div className="p-4 bg-red-50 border-t border-red-200">
                      <div className="flex items-center gap-2 text-red-700">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="text-sm font-medium">{sessionState.error}</span>
                      </div>
                    </div>
                  )
                }
                return null
              })()}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500">
            <p>Select an issue from the sidebar to view details</p>
          </div>
        )}
      </div>

      {/* Plan Modal */}
      {isPlanModalOpen && selectedIssue && (() => {
        const sessionState = getDevinSessionState(selectedIssue.number)
        const planOutput = sessionState.plan?.structured_output as PlanningStructuredOutput | undefined

        return (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4 modal-backdrop">
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col modal-content">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <h2 className="text-2xl font-bold text-gray-900">Devin Plan</h2>
                <button
                  onClick={() => setIsPlanModalOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded transition-colors"
                  aria-label="Close"
                >
                  <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6">
                {planOutput ? (
                  <div className="space-y-6">
                    {/* Root Cause */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Root Cause</h3>
                      <div className="prose prose-lg max-w-none">
                        <ReactMarkdown>{planOutput.root_cause || '*Not provided*'}</ReactMarkdown>
                      </div>
                    </div>

                    {/* Proposed Solution */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Proposed Solution</h3>
                      <div className="prose prose-lg max-w-none">
                        <ReactMarkdown>{planOutput.proposed_solution || '*Not provided*'}</ReactMarkdown>
                      </div>
                    </div>

                    {/* Implementation Details */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Implementation Details</h3>
                      <div className="prose prose-lg max-w-none">
                        <ReactMarkdown>{planOutput.implementation_details || '*Not provided*'}</ReactMarkdown>
                      </div>
                    </div>

                    {/* Confidence Score */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Confidence Score</h3>
                      <div className="text-gray-700">
                        {typeof planOutput.confidence_score === 'number' ? `${planOutput.confidence_score}/100` : 'Not provided'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-500">Plan details not available</div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-gray-200 flex justify-end">
                <button
                  onClick={handleExecutePlan}
                  disabled={sessionState.executionStatus === 'creating' || sessionState.executionStatus === 'polling'}
                  className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {(sessionState.executionStatus === 'creating' || sessionState.executionStatus === 'polling') && (
                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  )}
                  <span>Execute Plan</span>
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

export default App

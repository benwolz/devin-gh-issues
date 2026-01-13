import type { GitHubIssue } from './types'

/**
 * Fetches all open issues from a GitHub repository
 * @returns Promise resolving to an array of GitHub issues (excluding pull requests)
 * @throws Error if environment variables are missing or API request fails
 */
export async function fetchOpenIssues(): Promise<GitHubIssue[]> {
  // Support both process.env (via vite.config.ts define) and import.meta.env
  const repo = (process.env.GITHUB_REPO || import.meta.env.VITE_GITHUB_REPO) as string
  const token = (process.env.GITHUB_TOKEN || import.meta.env.VITE_GITHUB_TOKEN) as string

  if (!repo) {
    throw new Error('GITHUB_REPO or VITE_GITHUB_REPO environment variable is not set. Please create a .env file with GITHUB_REPO=owner/repo or VITE_GITHUB_REPO=owner/repo')
  }
  if (!token) {
    throw new Error('GITHUB_TOKEN or VITE_GITHUB_TOKEN environment variable is not set. Please create a .env file with GITHUB_TOKEN=your_token or VITE_GITHUB_TOKEN=your_token')
  }

  // Parse owner and repo from format "owner/repo"
  const [owner, repoName] = repo.split('/')
  if (!owner || !repoName) {
    throw new Error('GITHUB_REPO must be in format "owner/repo"')
  }

  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/issues?state=open`,
    {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
      },
    }
  )

  if (!response.ok) {
    throw new Error(`Failed to fetch issues: ${response.statusText}`)
  }

  const data = await response.json()
  // Filter out pull requests (they have a pull_request property)
  const issuesOnly = data.filter((item: GitHubIssue) => !item.pull_request)
  return issuesOnly
}


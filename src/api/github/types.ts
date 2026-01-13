export interface GitHubIssue {
  number: number
  title: string
  body: string
  state: string
  created_at: string
  pull_request?: {
    url: string
    html_url: string
    diff_url: string
    patch_url: string
  }
}


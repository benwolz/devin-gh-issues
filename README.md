# GitHub Issues Viewer with Devin AI Integration

A React application that displays GitHub issues from a repository and integrates with Devin AI to create and execute plans for solving issues.

## Features

- **GitHub Issues List**: View all open issues from a GitHub repository in a sidebar
- **Issue Details**: Click any issue to view its full details with markdown rendering
- **Devin AI Integration**: 
  - Create AI-powered plans to solve issues
  - View detailed plans with root cause analysis, proposed solutions, and implementation details
  - Execute plans to automatically create pull requests
  - View created PRs directly from the app

## Prerequisites

- Node.js (v20.19.0 or >=22.12.0 recommended)
- npm or yarn
- GitHub Personal Access Token
- Devin API Key

## Environment Setup

Create a `.env` file in the root directory with the following variables:

```env
# GitHub Configuration
# Format: owner/repo (e.g., facebook/react)
GITHUB_REPO=owner/repo
GITHUB_TOKEN=your_github_personal_access_token

# Devin AI Configuration
DEVIN_API_KEY=your_devin_api_key
```

Alternatively, you can use the Vite prefix for client-side variables:

```env
VITE_GITHUB_REPO=owner/repo
VITE_GITHUB_TOKEN=your_github_personal_access_token
VITE_DEVIN_API_KEY=your_devin_api_key
```

### Getting Your GitHub Token

1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate a new token with `repo` scope
3. Copy the token to your `.env` file

### Getting Your Devin API Key

1. Sign up or log in to [Devin AI](https://devin.ai)
2. Navigate to your API settings
3. Generate or copy your API key
4. Add it to your `.env` file

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variables**:
   - Create a `.env` file in the root directory
   - Add your GitHub and Devin credentials (see Environment Setup above)

3. **Start the development server**:
   ```bash
   npm run dev
   ```

4. **Open your browser**:
   - The app will be available at `http://localhost:5173` (or the port shown in the terminal)

## Usage

1. **View Issues**: The sidebar displays all open issues from your configured repository
2. **Select an Issue**: Click any issue to view its details on the right
3. **Create a Plan**: Click "Create Plan" to have Devin AI analyze the issue and generate a solution plan
4. **View Plan**: Once planning is complete, click "View and Execute Plan" to see the detailed plan
5. **Execute Plan**: Click "Execute Plan" in the modal to have Devin implement the solution
6. **View PR**: After execution completes, click "View PR" to see the created pull request

## Development

- **Build for production**:
  ```bash
  npm run build
  ```

- **Preview production build**:
  ```bash
  npm run preview
  ```

- **Lint code**:
  ```bash
  npm run lint
  ```

## Project Structure

```
src/
├── api/
│   ├── github/          # GitHub API integration
│   └── devin/           # Devin AI API integration
├── App.tsx              # Main application component
├── App.css              # Application styles
└── main.tsx             # Application entry point
```

## Technologies

- **React 19** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Styling
- **React Markdown** - Markdown rendering

## Notes

- The app uses a Vite proxy in development to handle CORS issues with the Devin API
- Session state is stored in component state (not persisted across page refreshes)
- Planning sessions wait for `status_enum: 'blocked'` before allowing execution

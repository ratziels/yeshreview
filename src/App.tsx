import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { DashboardPage } from './pages/DashboardPage'
import { FlashcardsPage } from './pages/FlashcardsPage'
import { ProgressPage } from './pages/ProgressPage'
import { QuizPage } from './pages/QuizPage'
import { ResultsPage } from './pages/ResultsPage'

export default function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container header-row">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true" />
            <div className="brand-text">
              <div className="brand-title">Reviewer</div>
              <div className="brand-subtitle">Adaptive quiz + progress tracking</div>
            </div>
          </div>
          <nav className="nav">
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/quiz">Quiz</NavLink>
            <NavLink to="/flashcards">Flashcards</NavLink>
            <NavLink to="/progress">Progress</NavLink>
          </nav>
        </div>
      </header>

      <main className="app-main">
        <div className="container">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/quiz" element={<QuizPage />} />
            <Route path="/flashcards" element={<FlashcardsPage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>

      <footer className="app-footer">
        <div className="container footer-row">
          <span className="muted">Offline-first. Saves progress on this device.</span>
          <span className="muted">Built for GitHub Pages.</span>
        </div>
      </footer>
    </div>
  )
}

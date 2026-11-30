import { Route, Routes } from 'react-router-dom'
import Header from './components/Header.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import AdminPages from './pages/admin/AdminPages.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import ResultsPage from './pages/ResultsPage.jsx'
import ServiceDetailsPage from './pages/ServiceDetailsPage.jsx'
import SignupPage from './pages/SignupPage.jsx'

export default function App() {
  return (
    <AuthProvider>
      <div className="app">
        <Header />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/services/:id" element={<ServiceDetailsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            {/* Pages that need an account. US-11/US-12 and US-10 replace these placeholders. */}
            <Route
              path="/favourites"
              element={
                <RequireAuth>
                  <h1>My favourites</h1>
                </RequireAuth>
              }
            />
            <Route
              path="/preferences"
              element={
                <RequireAuth>
                  <h1>Preferences</h1>
                </RequireAuth>
              }
            />
            <Route
              path="/admin/*"
              element={
                <RequireAuth role="admin">
                  <AdminPages />
                </RequireAuth>
              }
            />
            <Route path="*" element={<p>Page not found.</p>} />
          </Routes>
        </main>
      </div>
    </AuthProvider>
  )
}

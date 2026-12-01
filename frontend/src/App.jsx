import { Route, Routes } from 'react-router-dom'
import Header from './components/Header.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { LocationProvider } from './context/LocationContext.jsx'
import FavouritesPage from './pages/FavouritesPage.jsx'
import AdminPages from './pages/admin/AdminPages.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import PreferencesPage from './pages/PreferencesPage.jsx'
import ResultsPage from './pages/ResultsPage.jsx'
import ServiceDetailsPage from './pages/ServiceDetailsPage.jsx'
import SignupPage from './pages/SignupPage.jsx'

export default function App() {
  return (
    <AuthProvider>
      <LocationProvider>
      <div className="app">
        <Header />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/services/:id" element={<ServiceDetailsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            {/* Pages that need an account. US-10 replaces the admin placeholder. */}
            <Route
              path="/favourites"
              element={
                <RequireAuth>
                  <FavouritesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/preferences"
              element={
                <RequireAuth>
                  <PreferencesPage />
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
      </LocationProvider>
    </AuthProvider>
  )
}

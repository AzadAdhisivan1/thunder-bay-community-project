import { Link, Route, Routes } from 'react-router-dom'
import ServiceList from './ServiceList.jsx'
import UserList from './UserList.jsx'
import ServiceForm from './ServiceForm.jsx'
import './admin.css'

export default function AdminPages() {
  return <section className="admin-area">
    <nav aria-label="Administration"><Link to="/admin">Listings</Link><Link to="/admin/users">Users</Link></nav>
    <Routes>
      <Route path="users" element={<UserList />} />
      <Route index element={<ServiceList />} />
      <Route path="services/new" element={<ServiceForm />} />
      <Route path="services/:id/edit" element={<ServiceForm />} />
      <Route path="*" element={<p>Admin page not found.</p>} />
    </Routes>
  </section>
}

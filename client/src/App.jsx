import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import Overview from './pages/Overview.jsx';
import ServiceDetail from './pages/ServiceDetail.jsx';
import NewDeployment from './pages/NewDeployment.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <header className="container">
        <nav>
          <ul>
            <li>
              <strong>Release Tracker</strong>
            </li>
          </ul>
          <ul>
            <li>
              <NavLink to="/" end>
                Overview
              </NavLink>
            </li>
            <li>
              <NavLink to="/deploy">Record deployment</NavLink>
            </li>
          </ul>
        </nav>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/services/:id" element={<ServiceDetail />} />
          <Route path="/deploy" element={<NewDeployment />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}

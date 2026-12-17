import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import Overview from './pages/Overview.jsx';
import ServiceDetail from './pages/ServiceDetail.jsx';
import NewDeployment from './pages/NewDeployment.jsx';

const navClass = ({ isActive }) =>
  `rounded-md px-3 py-1.5 transition-colors ${
    isActive ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-100'
  }`;

export default function App() {
  return (
    <BrowserRouter>
      <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid size-7 place-items-center rounded-md bg-zinc-100 text-xs font-bold text-zinc-900">
                RT
              </span>
              Release Tracker
            </Link>
            <nav className="flex items-center gap-1">
              <NavLink to="/" end className={navClass}>
                Overview
              </NavLink>
            </nav>
          </div>
          <Link to="/deploy" className="btn-primary">
            <span aria-hidden="true">+</span> Record deployment
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/services/:id" element={<ServiceDetail />} />
          <Route path="/deploy" element={<NewDeployment />} />
          <Route
            path="*"
            element={
              <div className="card p-10 text-center">
                <p className="text-zinc-300">This page doesn't exist.</p>
                <Link to="/" className="btn-secondary mt-4">
                  Back to overview
                </Link>
              </div>
            }
          />
        </Routes>
      </main>
    </BrowserRouter>
  );
}

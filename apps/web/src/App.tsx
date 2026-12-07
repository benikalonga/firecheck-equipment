import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout, type NavItem } from './components/Layout';
import { useScope } from './hooks/useScope';
import { AssetPage } from './pages/AssetPage';
import { Assets } from './pages/Assets';
import { Compliance } from './pages/Compliance';
import { Defects } from './pages/Defects';
import { Round } from './pages/Round';
import { Settings } from './pages/Settings';
import { SyncIssues } from './pages/SyncIssues';

const NAV: NavItem[] = [
  { to: '/assets', label: 'Equipment', icon: '▤' },
  { to: '/defects', label: 'Defects', icon: '⚠' },
  { to: '/', label: 'Round', icon: '✓', primary: true },
  { to: '/compliance', label: 'Compliance', icon: '%' },
  { to: '/device', label: 'Device', icon: '⚙' },
];

export function App() {
  const { code } = useScope();
  return (
    <Layout title="Firecheck" scope={code} nav={NAV}>
      <Routes>
        <Route path="/" element={<Round />} />
        <Route path="/assets" element={<Assets />} />
        <Route path="/asset/:id" element={<AssetPage />} />
        <Route path="/defects" element={<Defects />} />
        <Route path="/compliance" element={<Compliance />} />
        <Route path="/device" element={<><SyncIssues /><Settings /></>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider } from '@/lib/AuthContext';
import Layout from '@/components/Layout';
import Dashboard from '@/pages/Dashboard';
import Projects from '@/pages/Projects';
import NewProject from '@/pages/NewProject';
import ProjectDetail from '@/pages/ProjectDetail';
import TowerDetail from '@/pages/TowerDetail';
import ApartmentDetail from '@/pages/ApartmentDetail';
import HolidayCalendar from '@/pages/HolidayCalendar';
import UserManagement from '@/pages/UserManagement';
import WorkflowFlowchart from '@/pages/WorkflowFlowchart';
import UploadWindowConfig from '@/pages/UploadWindowConfig';
import ProjectUploads from '@/pages/ProjectUploads';
import ApprovalQueue from '@/pages/ApprovalQueue';
import MyRequests from '@/pages/MyRequests';

const AuthenticatedApp = () => {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/new" element={<NewProject />} />
        <Route path="/projects/:projectId" element={<ProjectDetail />} />
        <Route path="/projects/:projectId/upload-window" element={<UploadWindowConfig />} />
        <Route path="/projects/:projectId/uploads" element={<ProjectUploads />} />
        <Route path="/approvals" element={<ApprovalQueue />} />
        <Route path="/my-requests" element={<MyRequests />} />
        <Route path="/projects/:projectId/towers/:towerId" element={<TowerDetail />} />
        <Route path="/projects/:projectId/towers/:towerId/apartments/:apartmentId" element={<ApartmentDetail />} />
        <Route path="/holidays" element={<HolidayCalendar />} />
        <Route path="/users" element={<UserManagement />} />
        <Route path="/workflow" element={<WorkflowFlowchart />} />
      </Route>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/register" element={<Navigate to="/" replace />} />
      <Route path="/forgot-password" element={<Navigate to="/" replace />} />
      <Route path="/reset-password" element={<Navigate to="/" replace />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
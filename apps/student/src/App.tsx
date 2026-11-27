import { Route, Routes } from 'react-router-dom';
import { MockBadge } from '@jingyun/ui';
import { AuthProvider } from './auth/AuthProvider';
import { FeaturesProvider } from './features/FeaturesProvider';
import { LoginPage } from './pages/LoginPage';
import { Shell } from './pages/Shell';
import { TodayPage } from './pages/today/TodayPage';
import { CoursePage } from './pages/course/CoursePage';
import { HomeworkPage } from './pages/homework/HomeworkPage';
import { HomeworkListPage } from './pages/homework/HomeworkListPage';
import { WrongBookPage } from './pages/wrong/WrongBookPage';
import { ReportPage } from './pages/report/ReportPage';
import { ClassroomPage } from './pages/classroom/ClassroomPage';
import { KpCatalogPage } from './pages/kp/KpCatalogPage';
import { KpHubPage } from './pages/kp/KpHubPage';
import { DiagnosisPage } from './pages/diagnosis/DiagnosisPage';
import { DiagnosisReportPage } from './pages/diagnosis/DiagnosisReportPage';

export function App() {
  return (
    <AuthProvider>
      <FeaturesProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* 课堂模式整屏接管:不挂 Shell(隐藏常规导航),B6 */}
          <Route path="/classroom/:sessionId" element={<ClassroomPage />} />
          <Route element={<Shell />}>
            <Route index element={<TodayPage />} />
            <Route path="/kp" element={<KpCatalogPage />} />
            <Route path="/kp/:nodeId" element={<KpHubPage />} />
            <Route path="/diagnosis" element={<DiagnosisPage />} />
            <Route path="/diagnosis/:sessionId/report" element={<DiagnosisReportPage />} />
            <Route path="/courses" element={<CoursePage />} />
            <Route path="/homework" element={<HomeworkListPage />} />
            <Route path="/homework/:assignmentId" element={<HomeworkPage />} />
            <Route path="/wrong-book" element={<WrongBookPage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="*" element={<TodayPage />} />
          </Route>
        </Routes>
      </FeaturesProvider>
      <MockBadge />
    </AuthProvider>
  );
}

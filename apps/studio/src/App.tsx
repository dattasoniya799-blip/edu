import { Navigate, Route, Routes } from 'react-router-dom';
import { MockBadge } from '@jingyun/ui';
import { AuthProvider } from './auth/AuthProvider';
import { FeaturesProvider } from './features/FeaturesProvider';
import { LoginPage } from './pages/LoginPage';
import { Shell } from './pages/Shell';
import { ExplorePage } from './pages/explore/ExplorePage';
import { KnowledgeUniversePage } from './pages/knowledge/KnowledgeUniversePage';
import { KpStudioPage } from './pages/kp/KpStudioPage';
import { AnimationGalleryPage } from './pages/animations/AnimationGalleryPage';
import { ReviewHubPage } from './pages/review/ReviewHubPage';
import { DiagnosisReportPage } from './pages/review/DiagnosisReportPage';
import { WrongHandoutPage } from './pages/wrong/WrongHandoutPage';
import { PracticeAttemptPage } from './pages/practice/PracticeAttemptPage';

export function App() {
  return (
    <AuthProvider>
      <FeaturesProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<Shell />}>
            <Route index element={<ExplorePage />} />
            <Route path="/knowledge" element={<KnowledgeUniversePage />} />
            <Route path="/kp/:nodeId" element={<KpStudioPage />} />
            <Route path="/animations" element={<AnimationGalleryPage />} />
            <Route path="/review" element={<ReviewHubPage />} />
            <Route path="/review/diagnosis/:sessionId/report" element={<DiagnosisReportPage />} />
            <Route path="/wrong" element={<WrongHandoutPage />} />
            <Route path="/practice/:assignmentId" element={<PracticeAttemptPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </FeaturesProvider>
      <MockBadge />
    </AuthProvider>
  );
}

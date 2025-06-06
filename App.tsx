import React from 'react';
import * as ReactRouterDom from 'react-router-dom';
import { UserProvider } from './hooks/useUser.tsx'; // 👈 MODIFICADO esta linha
import { Header } from './components/Layout/Header';
import { Footer } from './components/Layout/Footer';
import { LandingPage } from './pages/LandingPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { AuthPage } from './pages/AuthPage';

const App: React.FC = () => {
  return (
    <UserProvider> {/* 👈 ADICIONE esta linha */}
      <ReactRouterDom.HashRouter>
        <div className="flex flex-col min-h-screen bg-lightbg">
          <Header />
          <main className="flex-grow">
            <ReactRouterDom.Routes>
              <ReactRouterDom.Route path="/" element={<LandingPage />} />
              <ReactRouterDom.Route path="/calculator" element={<CalculatorPage />} />
              <ReactRouterDom.Route path="/dashboard" element={<DashboardPage />} />
              <ReactRouterDom.Route path="/profile" element={<ProfilePage />} />
              <ReactRouterDom.Route path="/auth" element={<AuthPage />} />
            </ReactRouterDom.Routes>
          </main>
          <Footer />
        </div>
      </ReactRouterDom.HashRouter>
    </UserProvider> {/* 👈 ADICIONE esta linha */}
  );
};

export default App;
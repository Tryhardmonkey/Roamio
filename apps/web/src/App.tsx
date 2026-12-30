import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { RegisterPage } from './features/auth/RegisterPage';
import { bootstrapSession } from './features/auth/session';
import { ChatPage } from './features/chat/ChatPage';
import { HomePage } from './features/home/HomePage';
import { AppLayout } from './features/layout/AppLayout';
import { ProfilePage } from './features/profile/ProfilePage';
import { MyRequestsPage } from './features/requests/MyRequestsPage';
import { TripRequestsPage } from './features/requests/TripRequestsPage';
import { CreateTripPage } from './features/trips/CreateTripPage';
import { MatchesPage } from './features/trips/MatchesPage';
import { MyTripsPage } from './features/trips/MyTripsPage';
import { SearchPage } from './features/trips/SearchPage';

export default function App() {
  useEffect(() => {
    void bootstrapSession();
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/trips" element={<MyTripsPage />} />
          <Route path="/trips/new" element={<CreateTripPage />} />
          <Route path="/trips/:id/matches" element={<MatchesPage />} />
          <Route path="/trips/:id/requests" element={<TripRequestsPage />} />
          <Route path="/trips/:id/chat" element={<ChatPage />} />
          <Route path="/requests" element={<MyRequestsPage />} />
          <Route path="/search" element={<SearchPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
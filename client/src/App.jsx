import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Login from './pages/Login';
import Register from './pages/Register';
import Home from './pages/Home';
import CreateGame from './pages/CreateGame';
import Lobby from './pages/Lobby';
import GameBoard from './pages/GameBoard';
import PostMortem from './pages/PostMortem';

function PrivateRoute({ children }) {
  const token = useAuthStore(s => s.token);
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/" element={<PrivateRoute><Home /></PrivateRoute>} />
      <Route path="/games/new" element={<PrivateRoute><CreateGame /></PrivateRoute>} />
      <Route path="/lobby/:id" element={<PrivateRoute><Lobby /></PrivateRoute>} />
      <Route path="/game/:id" element={<PrivateRoute><GameBoard /></PrivateRoute>} />
      <Route path="/game/:id/postmortem" element={<PrivateRoute><PostMortem /></PrivateRoute>} />
    </Routes>
  );
}

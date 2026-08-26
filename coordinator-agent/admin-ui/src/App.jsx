import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import Chat from './pages/Chat';
import Assets from './pages/Assets';
import AgentWriter from './pages/AgentWriter';
import AgentZhupu from './pages/AgentZhupu';
import AgentMusic from './pages/AgentMusic';
import AgentSinger from './pages/AgentSinger';
import AgentAmbassador from './pages/AgentAmbassador';
import TaskOrchestra from './pages/TaskOrchestra';
import AgentStatus from './pages/AgentStatus';
import Logs from './pages/Logs';
import WeChat from './pages/WeChat';
import Login from './pages/Login';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="chat" element={<Chat />} />
        <Route path="wechat" element={<WeChat />} />
        <Route path="assets" element={<Assets />} />
        <Route path="writer" element={<AgentWriter />} />
        <Route path="zhupu" element={<AgentZhupu />} />
        <Route path="music" element={<AgentMusic />} />
        <Route path="singer" element={<AgentSinger />} />
        <Route path="ambassador" element={<AgentAmbassador />} />
        <Route path="tasks" element={<TaskOrchestra />} />
        <Route path="agents" element={<AgentStatus />} />
        <Route path="logs" element={<Logs />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default App;

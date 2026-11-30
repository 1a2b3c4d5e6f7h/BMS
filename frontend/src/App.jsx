import { useState } from 'react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';

function App() {
    const [session, setSession] = useState(null);

    if (!session) {
        return <Login onLogin={setSession} />;
    }
      

   return (
    <Dashboard
        user={session.user}
        token={session.token}
    />
);
}

export default App;
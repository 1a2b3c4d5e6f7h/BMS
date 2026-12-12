import { useState, useEffect } from 'react';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Prevent duplicate refresh requests during React Strict Mode development.
let refreshPromise = null;
// Function to refresh the session using the refresh token.
function refreshSession() {
    if (!refreshPromise) {
        refreshPromise = fetch(`${API_URL}/api/auth/refresh`, {
            method: 'POST',
            credentials: 'include'
        })
            .then(async response => {
                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Session restoration failed.'
                    );
                }

                return result.data;
            })
            .finally(() => {
                refreshPromise = null;
            });
    }

    return refreshPromise;
}
// Attempt to restore the session on initial load.
function App() {
    const [session, setSession] = useState(null);
    const [checkingSession, setCheckingSession] = useState(true);
    // Use an effect to refresh the session when the component mounts.
       useEffect(() => {
        let active = true;

        refreshSession()
            .then(data => {
                if (active) {
                    setSession(data);
                }
            })
            .catch(() => {
                if (active) {
                    setSession(null);
                }
            })
            .finally(() => {
                if (active) {
                    setCheckingSession(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    if (checkingSession) {
        return <div>Checking session...</div>;
    }

    if (!session) {
        return <Login onLogin={setSession} />;
    }


   return (
    <Dashboard
        user={session.user}
        token={session.token}
        onLogout={() => setSession(null)}
    />
);
}

export default App;
import { useState } from 'react';
import './Login.css';
const API_URL = import.meta.env.VITE_API_URL;

function Login({ onLogin }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(event) {
        event.preventDefault();

        setError('');
        setLoading(true);

        try {
            const response = await fetch(
                `${API_URL}/api/auth/login`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                     credentials: 'include',
                    body: JSON.stringify({
                        email,
                        password,
                        credentials: 'include'
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Login failed.'
                );
            }

            onLogin(result.data);

        } catch (error) {
            setError(error.message);
        } finally {
            setLoading(false);
        }
    }

   
    return (
        <main className="login-page">
             <div className="login-brand">
                  <div className="brand-logo">B</div>
             </div>

             <section className="login-card">
               
            <h2>Customer Login</h2>

            <form onSubmit={handleSubmit} className="login-form">
                  
                   <div className="form-group">
                        <label htmlFor="email">Email address</label>
                        <input
                            id="email"
                            name="email"
                            type="email"
                            placeholder="Enter your email"
                            autoComplete="username"
                            value={email}
                            onChange={(event) =>
                                setEmail(event.target.value)
                            }
                            required
                        />
                    </div>

                <div className="form-group">
                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        name="password"
                        type="password"
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}

                    
                        required
                    />
                </div>

                {error && (<p className="login-error" role="alert">
                    {error}
                    </p>
                )}

                <button type="submit"
                className="login-button"
                 disabled={loading}>

                 {loading ? 'Logging in...' : 'Login'}
                </button>
            </form>
            <p className="login-footer">
                    Educational banking application
                </p>
        </section>
        </main>
    );
}

export default Login;
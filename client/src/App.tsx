import { useAuth } from './auth/AuthContext';
import { Dashboard } from './components/Dashboard';
import { LoginForm } from './components/LoginForm';

export default function App() {
  const { user, loading } = useAuth();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {loading ? (
        <p role="status" className="loading">
          Loading…
        </p>
      ) : user ? (
        <Dashboard user={user} />
      ) : (
        <LoginForm />
      )}
    </>
  );
}

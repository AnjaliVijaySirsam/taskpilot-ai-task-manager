import { useId, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';

type Mode = 'signin' | 'register';

const DEMO_PASSWORD = 'demo1234';

export function LoginForm() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const id = useId();

  const isRegister = mode === 'register';

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (isRegister) await register(name, email, password);
      else await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setPending(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setMode('signin');
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
  }

  return (
    <main id="main" tabIndex={-1} className="auth-page">
      <section className="auth-card" aria-labelledby={`${id}-title`}>
        <h1 id={`${id}-title`}>TaskPilot</h1>
        <p className="muted">
          A full-stack TypeScript demo: React client, REST API with JWT auth and roles, and an AI agent that manages
          your tasks through tool calls.
        </p>

        <form onSubmit={onSubmit} aria-describedby={error ? `${id}-error` : undefined}>
          <h2>{isRegister ? 'Create an account' : 'Sign in'}</h2>

          {isRegister && (
            <div className="field">
              <label htmlFor={`${id}-name`}>Name</label>
              <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
            </div>
          )}
          <div className="field">
            <label htmlFor={`${id}-email`}>Email</label>
            <input
              id={`${id}-email`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`${id}-password`}>Password{isRegister && ' (8+ characters)'}</label>
            <input
              id={`${id}-password`}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={isRegister ? 8 : undefined}
              required
            />
          </div>

          {error && (
            <p id={`${id}-error`} role="alert" className="error">
              {error}
            </p>
          )}

          <button type="submit" className="primary" disabled={pending} aria-busy={pending}>
            {pending ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode(isRegister ? 'signin' : 'register');
              setError(null);
            }}
          >
            {isRegister ? 'Have an account? Sign in' : 'New here? Create an account'}
          </button>
        </form>

        <div className="demo-box">
          <h2>Try the demo</h2>
          <p className="muted">
            Fill in a demo account (password <code>{DEMO_PASSWORD}</code>), then sign in. The admin sees everyone’s
            tasks; the member sees only their own.
          </p>
          <div className="row">
            <button type="button" onClick={() => fillDemo('member@demo.dev')}>
              Use member account
            </button>
            <button type="button" onClick={() => fillDemo('admin@demo.dev')}>
              Use admin account
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

import { useEffect, useState } from 'react';

type ApiStatus = 'carregando' | 'online' | 'offline';

export function App() {
  const [status, setStatus] = useState<ApiStatus>('carregando');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => setStatus(res.ok ? 'online' : 'offline'))
      .catch(() => setStatus('offline'));
  }, []);

  return (
    <main>
      <h1>Radar de Licitações</h1>
      <p>
        Status da API: <strong>{status}</strong>
      </p>
    </main>
  );
}

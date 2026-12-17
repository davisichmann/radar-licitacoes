import { Navigate, Outlet, useLocation } from 'react-router';
import { useSessao } from '../hooks/useSessao';
import { Carregando } from './Estados';

/**
 * Rota protegida: sem sessão, manda para /entrar lembrando de onde a pessoa veio
 * (?voltar=/perfis), para devolvê-la ao mesmo lugar depois do login.
 *
 * Isto é conveniência de interface, não segurança: quem protege os dados é a API,
 * que responde 401 sem sessão válida.
 */
export function ExigirLogin() {
  const sessao = useSessao();
  const local = useLocation();

  if (sessao.isPending) return <Carregando />;
  if (!sessao.data) {
    const voltar = encodeURIComponent(local.pathname + local.search);
    return <Navigate to={`/entrar?voltar=${voltar}`} replace />;
  }
  return <Outlet />;
}

import { BrowserRouter, Route, Routes } from 'react-router';
import { ExigirLogin } from './components/ExigirLogin';
import { CriarConta } from './pages/CriarConta';
import { EditarPerfil } from './pages/EditarPerfil';
import { Entrar } from './pages/Entrar';
import { MeusPerfis } from './pages/MeusPerfis';
import { NaoEncontrada } from './pages/NaoEncontrada';
import { TelaBusca } from './pages/TelaBusca';

/** Mapa de páginas do app. A busca é pública; perfis exigem login. */
export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TelaBusca />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/criar-conta" element={<CriarConta />} />
        <Route element={<ExigirLogin />}>
          <Route path="/perfis" element={<MeusPerfis />} />
          <Route path="/perfis/novo" element={<EditarPerfil />} />
          <Route path="/perfis/:id" element={<EditarPerfil />} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Routes>
    </BrowserRouter>
  );
}

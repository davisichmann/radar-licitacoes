import { BrowserRouter, Route, Routes } from 'react-router';
import { ExigirLogin } from './components/ExigirLogin';
import { Acompanhando } from './pages/Acompanhando';
import { CriarConta } from './pages/CriarConta';
import { Descadastrar } from './pages/Descadastrar';
import { EditarPerfil } from './pages/EditarPerfil';
import { Entrar } from './pages/Entrar';
import { MeusPerfis } from './pages/MeusPerfis';
import { NaoEncontrada } from './pages/NaoEncontrada';
import { Novidades } from './pages/Novidades';
import { TelaBusca } from './pages/TelaBusca';

/** Mapa de páginas do app. A busca é pública; novidades e perfis exigem login. */
export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TelaBusca />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/criar-conta" element={<CriarConta />} />
        <Route path="/descadastrar" element={<Descadastrar />} />
        <Route element={<ExigirLogin />}>
          <Route path="/novidades" element={<Novidades />} />
          <Route path="/acompanhando" element={<Acompanhando />} />
          <Route path="/perfis" element={<MeusPerfis />} />
          <Route path="/perfis/novo" element={<EditarPerfil />} />
          <Route path="/perfis/:id" element={<EditarPerfil />} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Routes>
    </BrowserRouter>
  );
}

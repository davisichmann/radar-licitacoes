import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErroApi } from '../api/cliente';
import { MODALIDADES, UFS } from '../api/editais';
import {
  PERFIL_VAZIO,
  separarSugestao,
  type Cnae,
  type DadosPerfil,
  type Perfil,
} from '../api/perfis';
import { CampoPalavras, juntarPalavras } from '../components/CampoPalavras';
import { CampoTexto } from '../components/CampoTexto';
import { Pagina } from '../components/Pagina';
import { PreviaPerfil } from '../components/PreviaPerfil';
import { SeletorCnae } from '../components/SeletorCnae';
import { usePerfis, useSalvarPerfil } from '../hooks/usePerfis';
import { suavizarCaixaAlta } from '../lib/formatos';
import styles from '../components/EditorPerfil.module.css';
import formulario from './Formulario.module.css';

/** No formulário os CNAEs ficam inteiros (código + descrição + sugestões); a API só quer os códigos. */
type Rascunho = Omit<DadosPerfil, 'cnaes'> & { cnaes: Cnae[] };

const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

function alternar<T>(lista: T[], item: T) {
  return lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item];
}

function Secao(props: { numero: number; titulo: string; descricao: string; children: ReactNode }) {
  return (
    <fieldset className={styles.secao}>
      <legend className={styles.legenda}>
        <span className={styles.numeroSecao}>{props.numero}</span>
        {props.titulo}
      </legend>
      <p className={styles.descricaoSecao}>{props.descricao}</p>
      {props.children}
    </fieldset>
  );
}

function CampoValor(props: {
  rotulo: string;
  valor: number | null;
  onMudar: (v: number | null) => void;
}) {
  const id = useId();
  return (
    <div className={styles.campoValor}>
      <label htmlFor={id} className={styles.rotulo}>
        {props.rotulo}
      </label>
      <span className={styles.moeda}>
        <span aria-hidden="true">R$</span>
        <input
          id={id}
          inputMode="numeric"
          placeholder="—"
          value={props.valor === null ? '' : inteiro.format(props.valor)}
          // Só dígitos: "150.000" vira 150000. Centavos não fazem diferença num filtro de faixa.
          onChange={(e) => {
            const digitos = e.target.value.replace(/\D/g, '');
            props.onMudar(digitos ? Number(digitos) : null);
          }}
        />
      </span>
    </div>
  );
}

/** Só os campos editáveis (id e datas ficam de fora do que vai para a API). */
function paraRascunho(perfil: Perfil | null): Rascunho {
  if (!perfil) return { ...PERFIL_VAZIO, cnaes: [] };
  const { nome, palavrasChave, cnaes, ufs, modalidades } = perfil;
  const { valorMinimo, valorMaximo, alertaEmail, alertaWhatsapp, ativo } = perfil;
  return {
    nome,
    palavrasChave,
    cnaes,
    ufs,
    modalidades,
    valorMinimo,
    valorMaximo,
    alertaEmail,
    alertaWhatsapp,
    ativo,
  };
}

function Formulario({ perfil }: { perfil: Perfil | null }) {
  const navegar = useNavigate();
  const salvar = useSalvarPerfil(perfil?.id ?? null);
  const [r, setR] = useState<Rascunho>(() => paraRascunho(perfil));
  const mudar = (parcial: Partial<Rascunho>) => setR((atual) => ({ ...atual, ...parcial }));

  // useMemo: o mesmo objeto enquanto nada muda, para a prévia não refazer a consulta à toa.
  const dados = useMemo<DadosPerfil>(() => ({ ...r, cnaes: r.cnaes.map((c) => c.codigo) }), [r]);

  const erros = salvar.error instanceof ErroApi ? salvar.error.campos : {};
  const erroGeral = salvar.isError && !Object.keys(erros).length ? salvar.error.message : null;

  function enviar(e: FormEvent) {
    e.preventDefault();
    salvar.mutate(dados, { onSuccess: () => navegar('/perfis') });
  }

  return (
    <div className={styles.layout}>
      <form className={styles.form} onSubmit={enviar} noValidate>
        <Secao numero={1} titulo="Nome do perfil" descricao="Para você reconhecer nos alertas.">
          <CampoTexto
            rotulo="Nome"
            placeholder="Ex.: Informática no Sul"
            value={r.nome}
            maxLength={80}
            onChange={(e) => mudar({ nome: e.target.value })}
            erro={erros.nome}
          />
        </Secao>

        <Secao
          numero={2}
          titulo="O que você vende"
          descricao="Informe o CNAE e escolha entre as sugestões, ou escreva suas próprias palavras. Os editais são encontrados pelo texto do objeto."
        >
          <SeletorCnae
            selecionados={r.cnaes}
            onAdicionar={(c) => mudar({ cnaes: [...r.cnaes, c].slice(0, 10) })}
          />

          {r.cnaes.length > 0 && (
            <ul className={styles.cnaes}>
              {r.cnaes.map((c) => {
                const faltam = c.sugestoes.filter((s) =>
                  separarSugestao(s).some(
                    (p) =>
                      !r.palavrasChave.some(
                        (x) => x.toLocaleLowerCase('pt-BR') === p.toLocaleLowerCase('pt-BR'),
                      ),
                  ),
                );
                return (
                  <li key={c.codigo} className={styles.cnae}>
                    <div className={styles.cnaeCabeca}>
                      <span className={styles.codigo}>{c.codigoFormatado}</span>
                      <span className={styles.cnaeDescricao}>{suavizarCaixaAlta(c.descricao)}</span>
                      <button
                        type="button"
                        className={styles.remover}
                        aria-label={`Remover CNAE ${c.codigoFormatado}`}
                        onClick={() =>
                          mudar({ cnaes: r.cnaes.filter((x) => x.codigo !== c.codigo) })
                        }
                      >
                        ×
                      </button>
                    </div>
                    {c.sugestoes.length === 0 ? (
                      <p className={styles.dica}>
                        Este CNAE não tem sugestões de palavras: escreva as suas abaixo.
                      </p>
                    ) : faltam.length > 0 ? (
                      <div className={styles.sugestoes}>
                        <span className={styles.dica}>Sugestões:</span>
                        {faltam.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={styles.sugestao}
                            onClick={() =>
                              mudar({
                                palavrasChave: juntarPalavras(r.palavrasChave, separarSugestao(s)),
                              })
                            }
                          >
                            + {s}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.dica}>
                        Todas as sugestões deste CNAE já estão nas palavras-chave.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <CampoPalavras
            palavras={r.palavrasChave}
            onMudar={(palavrasChave) => mudar({ palavrasChave })}
            erro={erros.palavrasChave}
          />
          {r.palavrasChave.length === 0 && r.cnaes.length > 0 && (
            <p className={styles.aviso}>
              Sem palavras-chave, o Radar usa todas as sugestões dos CNAEs escolhidos. Escolher
              algumas deixa os alertas mais certeiros.
            </p>
          )}
        </Secao>

        <Secao numero={3} titulo="Onde e quanto" descricao="Deixe em branco para não filtrar.">
          <div className={styles.grupoCampo}>
            <span className={styles.rotulo} id="rotulo-ufs">
              Estados{' '}
              {r.ufs.length > 0 && <span className={styles.contagem}>{r.ufs.length} marcados</span>}
            </span>
            <div className={styles.ufs} role="group" aria-labelledby="rotulo-ufs">
              {UFS.map((uf) => (
                <button
                  key={uf}
                  type="button"
                  aria-pressed={r.ufs.includes(uf)}
                  onClick={() => mudar({ ufs: alternar(r.ufs, uf) })}
                >
                  {uf}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.grupoCampo}>
            <span className={styles.rotulo} id="rotulo-modalidades">
              Modalidades
            </span>
            <div className={styles.opcoesMarcar} role="group" aria-labelledby="rotulo-modalidades">
              {MODALIDADES.map((m) => (
                <label key={m.id}>
                  <input
                    type="checkbox"
                    checked={r.modalidades.includes(m.id)}
                    onChange={() => mudar({ modalidades: alternar(r.modalidades, m.id) })}
                  />
                  {m.nome}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.grupoCampo} data-erro={Boolean(erros.valorMinimo)}>
            <div className={styles.faixa}>
              <CampoValor
                rotulo="Valor mínimo"
                valor={r.valorMinimo}
                onMudar={(valorMinimo) => mudar({ valorMinimo })}
              />
              <CampoValor
                rotulo="Valor máximo"
                valor={r.valorMaximo}
                onMudar={(valorMaximo) => mudar({ valorMaximo })}
              />
            </div>
            <span className={erros.valorMinimo ? styles.erroCampo : styles.dica}>
              {erros.valorMinimo ?? 'Editais com valor sigiloso continuam aparecendo.'}
            </span>
          </div>
        </Secao>

        <Secao
          numero={4}
          titulo="Alertas"
          descricao="Um resumo por dia com os editais novos deste perfil."
        >
          <div className={styles.opcoesMarcar}>
            <label>
              <input
                type="checkbox"
                checked={r.alertaEmail}
                onChange={(e) => mudar({ alertaEmail: e.target.checked })}
              />
              Por e-mail
            </label>
            <label data-desabilitado="true">
              <input type="checkbox" checked={false} disabled />
              Por WhatsApp <span className={styles.embreve}>em breve</span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={r.ativo}
                onChange={(e) => mudar({ ativo: e.target.checked })}
              />
              Perfil ativo <span className={styles.dica}>(desmarque para pausar sem apagar)</span>
            </label>
          </div>
        </Secao>

        {erroGeral && (
          <p className={formulario.erroGeral} role="alert">
            {erroGeral}
          </p>
        )}
        {Object.keys(erros).length > 0 && (
          <p className={formulario.erroGeral} role="alert">
            Confira os campos marcados em vermelho.
          </p>
        )}

        <div className={styles.barraSalvar}>
          <button type="submit" className={formulario.primario} disabled={salvar.isPending}>
            {salvar.isPending ? 'Salvando…' : perfil ? 'Salvar alterações' : 'Criar perfil'}
          </button>
          <Link to="/perfis" className={formulario.link}>
            Cancelar
          </Link>
        </div>
      </form>

      <PreviaPerfil dados={dados} />
    </div>
  );
}

export function EditarPerfil() {
  const { id } = useParams();
  const perfis = usePerfis();
  const novo = id === undefined;
  const perfil = novo ? null : perfis.data?.find((p) => String(p.id) === id);

  let conteudo: ReactNode;
  if (novo) conteudo = <Formulario perfil={null} />;
  else if (perfis.isPending) conteudo = <p className={styles.dica}>Carregando perfil…</p>;
  else if (perfis.isError) conteudo = <p className={styles.erroCampo}>{perfis.error.message}</p>;
  else if (!perfil)
    conteudo = (
      <p className={styles.dica}>
        Perfil não encontrado. <Link to="/perfis">Voltar para Meus perfis</Link>
      </p>
    );
  // key: se o id mudar, o formulário recomeça com os dados do outro perfil.
  else conteudo = <Formulario key={perfil.id} perfil={perfil} />;

  return (
    <Pagina secao="perfis">
      <main className={styles.pagina}>
        <p className={styles.trilha}>
          <Link to="/perfis">Meus perfis</Link> / {novo ? 'Novo' : 'Editar'}
        </p>
        <h2 className={styles.titulo}>
          {novo ? 'Novo perfil' : (perfil?.nome ?? 'Editar perfil')}
        </h2>
        {conteudo}
      </main>
    </Pagina>
  );
}

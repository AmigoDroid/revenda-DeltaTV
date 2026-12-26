import { useEffect } from 'react';
import { rp } from '../api.js';
import { Icon } from '../icons.jsx';
import { Empty, LoadError, Page, useLoad } from '../ui.jsx';
import { PANEL_GUIDES, PARTNER_ONLY } from '../tutorials-data.js';
import { useActivate } from './activate.jsx';

const https = (url) => (/^https:\/\//i.test(url || '') ? url : null);

function Guide({ guide }) {
  const activate = useActivate();
  useEffect(() => { const t = setTimeout(() => window.scrollTo({ top: 0 }), 0); return () => clearTimeout(t); }, [guide.slug]);
  return (
    <Page title={guide.title} sub={guide.summary}>
      <a className="btn small ghost tut-back" href="#/tutoriais">← Todos os tutoriais</a>
      <article className="card tut">
        {guide.body && <p className="tut-body">{guide.body}</p>}
        {https(guide.imageUrl) && <img className="tut-img" src={guide.imageUrl} alt="" />}
        {https(guide.videoUrl) && <a className="btn primary" href={guide.videoUrl} target="_blank" rel="noopener noreferrer"><Icon name="external-link" />Assistir vídeo</a>}
        <ol className="dv-steps">
          {(guide.steps || []).map((step, i) => (
            <li key={step.title}><b>{i + 1}</b><span><strong>{step.title}</strong>{step.body}{step.tip && <small>{step.tip}</small>}</span></li>
          ))}
        </ol>
        {guide.activate && <button type="button" className="btn primary" onClick={() => activate()}><Icon name="plus" />Ativar dispositivo</button>}
        {guide.go && <a className="btn primary" href={`#/${guide.go}`}>{guide.goLabel}</a>}
      </article>
    </Page>
  );
}

export default function Tutorials({ me, sub }) {
  const load = useLoad(() => rp('/help'));
  const panel = PANEL_GUIDES.filter((g) => !g.network || me.canBuyCredits || me.canCreateResellers);
  const own = new Set(panel.map((g) => g.slug));
  // Os do servidor (TV Roku e o que o admin publicar) entram junto com os do painel.
  const server = (load.data?.data || []).filter((a) => !PARTNER_ONLY.has(a.slug) && !own.has(a.slug));
  const all = [...panel, ...server];
  const guide = all.find((g) => g.slug === sub);
  if (guide) return <Guide guide={guide} />;
  if (sub && !load.data && !load.error) return <p className="muted">Carregando…</p>;
  const groups = [...new Set(all.map((g) => g.category || 'Outros'))];
  return (
    <Page title="Tutoriais" sub="Toque em um assunto para ver o passo a passo.">
      <LoadError load={load} />
      {groups.map((name) => (
        <section key={name} className="tut-group">
          <h2 className="dv-title">{name}</h2>
          <div className="links">
            {all.filter((g) => (g.category || 'Outros') === name).map((g) => (
              <a className="link-card" key={g.slug} href={`#/tutoriais/${g.slug}`}>
                <span className="link-ic"><Icon name="list-video" /></span>
                <div><b>{g.title}</b><small>{g.summary}</small></div>
                <Icon name="chevron-down" className="icon--sm tut-go" />
              </a>
            ))}
          </div>
        </section>
      ))}
      {!all.length && <Empty icon="list-video" title="Nenhum tutorial publicado" />}
    </Page>
  );
}

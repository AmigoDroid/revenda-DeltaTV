import { PageHead } from '../ui.jsx';
import SettingsForm from './SettingsForm.jsx';

export default function Aparencia() {
  return (
    <section className="page">
      <PageHead title="Aparência do app" />
      <SettingsForm path="/partner/branding" title="Marca e textos"
        fields={[['appName', 'Nome do app', 'text', 40], ['logoUrl', 'Endereço da logo (https)', 'url', 500], ['notice', 'Aviso na tela inicial', 'text', 160], ['welcomeText', 'Texto de boas-vindas', 'area', 300]]}
        preview={(f) => (
          <div className="card card--pad" aria-label="Como o cliente vê">
            <h2 className="card-title">Como o cliente vê</h2>
            {/^https:\/\//i.test(f.logoUrl || '') && <img src={f.logoUrl} alt="" style={{ maxHeight: 56, maxWidth: '100%' }} />}
            <p><b>{f.appName || 'DeltaTV'}</b></p>
            {f.notice && <p className="callout">{f.notice}</p>}
            <p className="muted">{f.welcomeText}</p>
          </div>
        )} />
    </section>
  );
}

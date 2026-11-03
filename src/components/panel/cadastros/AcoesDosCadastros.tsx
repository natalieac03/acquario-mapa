/**
 * Ações da aba Cadastros (novo, importar, modelo e exportar CSV) e o formulário de
 * inclusão sem dados pessoais.
 */
import { CheckCircle2, Download, FileDown, LoaderCircle, MapPin, Plus, ShieldCheck, Upload } from "lucide-react";
import type { RegistrationFollowUpStatus, RegistrationSource } from "../../../types/registrations";
import { REGISTRATION_SOURCES, REGISTRATION_SOURCE_LABELS, REGISTRATION_STATUS_LABELS } from "../../../utils/registrations/index.ts";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function AcoesDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, fileInputRef, showForm, setShowForm, cep, setCep, externalReference, setExternalReference, source, setSource, followUpStatus, setFollowUpStatus, consentChannel, setConsentChannel, consentVersion, setConsentVersion, retentionUntil, setRetentionUntil, consentConfirmed, setConsentConfirmed, resolvedCep, setResolvedCep, working, handleCepLookup, handleSubmit, handleImport, handleExport, handleTemplate } = visao;
  return (
    <>
        <section className="registration-actions">
          <button type="button" onClick={() => setShowForm((current) => !current)}><Plus size={15} /> Novo cadastro</button>
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={working}><Upload size={15} /> Importar CSV</button>
          <button type="button" onClick={handleTemplate}><FileDown size={15} /> Modelo CSV</button>
          <button type="button" onClick={handleExport} disabled={model.filteredItems.length === 0}><Download size={15} /> Exportar agregado</button>
          <input ref={fileInputRef} className="sr-only" type="file" accept=".csv,text/csv" onChange={(event) => void handleImport(event.target.files?.[0])} />
        </section>

        {showForm && (
          <form className="registration-form" onSubmit={(event) => void handleSubmit(event)}>
            <div className="analysis-section-heading"><span><Plus size={14} /> Cadastro sem dados pessoais</span></div>
            <label><span>CEP</span><div className="registration-cep-row"><input value={cep} onChange={(event) => { setCep(event.target.value); setResolvedCep(null); }} inputMode="numeric" placeholder="00000-000" maxLength={9} /><button type="button" onClick={() => void handleCepLookup()} disabled={working}>{working ? <LoaderCircle className="spin" size={14} /> : <MapPin size={14} />} Localizar</button></div></label>
            {resolvedCep && <div className="registration-resolved"><CheckCircle2 size={15} /><span><strong>{resolvedCep.neighborhood}</strong><small>{resolvedCep.municipalityName} · CEP {resolvedCep.cep.slice(0, 5)}-xxx</small></span></div>}
            <label><span>Referência externa (opcional)</span><input value={externalReference} onChange={(event) => setExternalReference(event.target.value)} maxLength={200} placeholder="Ex.: CRM-0001; será guardado apenas como hash" /></label>
            <div className="registration-form-grid">
              <label><span>Origem</span><select value={source} onChange={(event) => setSource(event.target.value as RegistrationSource)}>{REGISTRATION_SOURCES.map((item) => <option value={item} key={item}>{REGISTRATION_SOURCE_LABELS[item]}</option>)}</select></label>
              <label><span>Acompanhamento</span><select value={followUpStatus} onChange={(event) => setFollowUpStatus(event.target.value as Exclude<RegistrationFollowUpStatus, "revoked">)}>{["pending", "contacted", "completed"].map((item) => <option value={item} key={item}>{REGISTRATION_STATUS_LABELS[item as RegistrationFollowUpStatus]}</option>)}</select></label>
              <label><span>Canal do consentimento</span><input value={consentChannel} onChange={(event) => setConsentChannel(event.target.value)} required /></label>
              <label><span>Versão do termo</span><input value={consentVersion} onChange={(event) => setConsentVersion(event.target.value)} required /></label>
            </div>
            <label><span>Reter até</span><input type="date" value={retentionUntil} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setRetentionUntil(event.target.value)} required /></label>
            <label className="registration-consent"><input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} /><span>Confirmo que o consentimento e sua versão foram registrados na origem.</span></label>
            <button className="registration-submit" type="submit" disabled={working || !resolvedCep || !consentConfirmed}>{working ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Salvar cadastro minimizado</button>
          </form>
        )}

    </>
  );
}

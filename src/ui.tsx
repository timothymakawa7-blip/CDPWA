import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AlertCircle, Check, ChevronDown, ClipboardList, HeartPulse, LoaderCircle, X } from './icons.tsx'
import { cancerTypes, countiesByRegion, regions, regionOf, sexOptions, specialties } from '../shared/catalog.ts'
import type { DoctorProfile, PatientProfile } from '../shared/types.ts'

export const initials = (name: string) => name.replace(/^Dr\.\s+/i,'').trim().split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase()
const eat = 'Africa/Nairobi'
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: eat, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const instant = (value: string | number) => new Date(typeof value === 'number' ? value : value.length === 10 ? value + 'T12:00:00Z' : value.replace(' ','T') + (value.includes('Z') ? '' : 'Z'))
export const dateLabel = (value: string | number, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-KE', { timeZone: eat, ...options }).format(instant(value))
export const timeLabel = (value: number) => dateLabel(value, { hour: 'numeric', minute: '2-digit', hour12: true })
export const slotLabel = (value: number) => dateLabel(value, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + timeLabel(value) + ' EAT'
export const titleCase = (value: string) => value.replaceAll('_',' ').replace(/^./, letter => letter.toUpperCase())
export const formText = (form: FormData, key: string) => String(form.get(key) ?? '')

export function Brand() {
  return <div className="brand"><span className="brand-icon"><HeartPulse size={23} strokeWidth={2.05}/></span><span><strong>Tiba Oncology</strong><small>CANCER CARE PORTAL</small></span></div>
}
export function Avatar({ name, color = 'green', size = '' }: { name: string; color?: string; size?: string }) {
  return <span aria-hidden="true" className={['avatar',color,size].join(' ')}>{initials(name)}</span>
}
export function Button({ children, onClick, type = 'button', kind = 'primary', disabled = false, className = '' }:
  { children: ReactNode; onClick?: () => void; type?: 'button' | 'submit'; kind?: 'primary' | 'secondary' | 'quiet' | 'danger'; disabled?: boolean; className?: string }) {
  return <button type={type} className={'button ' + kind + ' ' + className} onClick={onClick} disabled={disabled}>{children}</button>
}
export function Badge({ status, label }: { status: string; label?: string }) {
  return <span className={'badge status-' + status}><span/>{label ?? titleCase(status)}</span>
}
export function Header({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>
}
export function Panel({ title, subtitle, action, children, className = '' }:
  { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={'panel ' + className}>{(title || action) && <div className="panel-head"><div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>{action}</div>}{children}</section>
}
export function Empty({ title, children, icon = <ClipboardList size={21}/> }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return <div className="empty"><span className="icon-box">{icon}</span><strong>{title}</strong>{children && <div>{children}</div>}</div>
}
export function Loading() { return <div className="loading" role="status"><LoaderCircle size={20}/> Loading…</div> }
export function ErrorLine({ text }: { text: string }) { return <p className="error-line" role="alert"><AlertCircle size={17}/>{text}</p> }
export function CheckLabel({ children, name, defaultChecked }: { children: ReactNode; name: string; defaultChecked?: boolean }) {
  return <label className="check-label"><input type="checkbox" name={name} defaultChecked={defaultChecked}/><span>{children}</span></label>
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Select({ children, ...props }: React.ComponentProps<'select'>) {
  return <span className="select-wrap"><select {...props}>{children}</select><ChevronDown size={15} aria-hidden="true"/></span>
}
export function CountyFields({ defaultCounty = 'Nairobi' }: { defaultCounty?: string }) {
  const [region, setRegion] = useState(() => regionOf(defaultCounty) || 'Nairobi')
  const [county, setCounty] = useState(defaultCounty)
  return <div className="form-grid">
    <Field label="Region"><Select value={region} onChange={event => {
      const next = event.target.value as typeof region
      setRegion(next)
      setCounty(countiesByRegion[next][0])
    }}>{regions.map(value => <option key={value}>{value}</option>)}</Select></Field>
    <Field label="County"><Select name="county" value={county} onChange={event => setCounty(event.target.value)}>
      {countiesByRegion[region].map(value => <option key={value}>{value}</option>)}
    </Select></Field>
  </div>
}
export function PatientFields({ data }: { data?: PatientProfile }) {
  const savedCancerType = data?.cancer_type ?? ''
  const isListed = cancerTypes.some(type => type === savedCancerType)
  const [cancerType, setCancerType] = useState(savedCancerType && !isListed ? 'Other' : savedCancerType)
  const [customCancerType, setCustomCancerType] = useState(isListed ? '' : savedCancerType)
  return <>
    <CountyFields defaultCounty={data?.county}/>
    <div className="form-grid">
      <Field label="Sex"><Select name="sex" required defaultValue={data?.sex ?? ''}>
        <option value="" disabled>Select your sex</option>
        {sexOptions.map(sex => <option key={sex}>{sex}</option>)}
      </Select></Field>
      <Field label="Cancer type"><Select name="cancerType" required value={cancerType} onChange={event => setCancerType(event.target.value)}>
        <option value="" disabled>Select a cancer type</option>
        {cancerTypes.map(type => <option key={type} value={type}>{type === 'Other' ? 'Other (enter name)' : type}</option>)}
      </Select></Field>
    </div>
    {cancerType === 'Other' && <Field label="Name of cancer type">
      <input name="customCancerType" required maxLength={120} pattern={'.*\\S.*'} value={customCancerType} onChange={event => setCustomCancerType(event.target.value)}/>
    </Field>}
    <Field label="Communications"><Select name="communications" defaultValue={data?.communications ?? 'in_app'}><option value="in_app">All in-app updates</option><option value="in_app_only_essential">Essential updates only</option></Select></Field>
    <Field label="Medical background (optional)" hint="Enter fictional information for the demonstration."><textarea name="background" defaultValue={data?.background} rows={3} maxLength={2500}/></Field>
  </>
}
export function DoctorFields({ data }: { data?: DoctorProfile }) {
  return <>
    <CountyFields defaultCounty={data?.county}/>
    <div className="form-grid">
      <Field label="Specialty"><Select name="specialty" defaultValue={data?.specialty}>{specialties.map(type => <option key={type}>{type}</option>)}</Select></Field>
      <Field label="Consultation method"><Select name="method" defaultValue={data?.method ?? 'both'}><option value="both">Online and hospital</option><option value="online">Online only</option><option value="physical">Hospital only</option></Select></Field>
      <Field label="Hospital affiliation"><input name="hospital" defaultValue={data?.hospital} required maxLength={120}/></Field>
      <Field label="Professional registration"><input name="registration" defaultValue={data?.registration} required maxLength={80}/></Field>
    </div>
    <Field label="Qualifications"><textarea name="qualifications" defaultValue={data?.qualifications} required rows={2} maxLength={400}/></Field>
    <Field label="Professional bio (optional)"><textarea name="bio" defaultValue={data?.bio} rows={2} maxLength={1200}/></Field>
  </>
}
export function Form({ onSubmit, children, resetOnSuccess = false, className = '' }:
  { onSubmit: (data: FormData) => Promise<boolean>; children: (busy: boolean) => ReactNode; resetOnSuccess?: boolean; className?: string }) {
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const form = event.currentTarget
    try { if (await onSubmit(new FormData(form)) && resetOnSuccess) form.reset() }
    finally { setBusy(false) }
  }
  return <form className={'stack-form ' + className} onSubmit={submit}>{children(busy)}</form>
}
export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    ref.current?.showModal()
    const onError = (event: Event) => setError((event as CustomEvent<string>).detail)
    window.addEventListener('tiba-form-error', onError)
    return () => window.removeEventListener('tiba-form-error', onError)
  }, [])
  return <dialog ref={ref} onCancel={event => { event.preventDefault(); close() }} aria-label={title}>
    <div className="dialog-heading"><h2>{title}</h2><button aria-label="Close dialog" className="icon-button" onClick={close}><X size={20}/></button></div>
    {error && <div className="dialog-error"><ErrorLine text={error}/></div>}
    {children}
  </dialog>
}
export function Feedback({ feedback, close }: { feedback: { text: string; success: boolean }; close: () => void }) {
  return <div className={'toast ' + (feedback.success ? 'success' : 'failed')} role={feedback.success ? 'status' : 'alert'}>
    {feedback.success ? <Check size={19}/> : <AlertCircle size={19}/>}<span>{feedback.text}</span><button className="icon-button" aria-label="Dismiss message" onClick={close}><X size={16}/></button>
  </div>
}

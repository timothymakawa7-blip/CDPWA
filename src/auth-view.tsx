import { useState } from 'react'
import { BadgeCheck, HeartHandshake, LockKeyhole, ShieldCheck } from './icons.tsx'
import { api } from './api.ts'
import { attachmentProblem, profileBody, ProfileFiles } from './profile-files.tsx'
import { demoAccounts } from '../shared/demo.ts'
import type { Session } from '../shared/types.ts'
import { Brand, Button, CheckLabel, DoctorFields, ErrorLine, Field, Form, PatientFields, Select, formText } from './ui.tsx'

export function AuthView({ session, onSession }: { session: Session; onSession: (session: Session) => void }) {
  const [register, setRegister] = useState(false)
  const [role, setRole] = useState<'patient'|'doctor'>('patient')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const fileError = attachmentProblem(files)
  async function authenticate(path: string, data: unknown) {
    setError('')
    setPending(true)
    try { onSession(await api<Session>(path, 'POST', data)); return true }
    catch (error) { setError(error instanceof Error ? error.message : 'Try again shortly.'); return false }
    finally { setPending(false) }
  }
  function createAccount(data: FormData) {
    if (fileError || (role === 'doctor' && !files.length)) return Promise.resolve(false)
    return authenticate('/auth/register', profileBody(data, files, { role, privacy: data.has('privacy') }))
  }
  function toggle() { setError(''); setFiles([]); setRegister(!register) }
  return <div className="auth-shell">
    <div className="auth-story">
      <Brand/>
      <div className="auth-story-copy"><span className="auth-kicker"><HeartHandshake size={17}/> CONNECTED CANCER CARE</span>
        <h1>Care that stays<br/>with you.</h1>
        <p>A shared space for patients and oncology teams to coordinate appointments, records, and follow-up.</p>
        <div className="auth-promises"><span><ShieldCheck size={19}/> Patient-controlled sharing</span><span><BadgeCheck size={19}/> Demo-reviewed specialists</span></div>
      </div>
      <small>Tiba Oncology <span>·</span> Kenyan healthcare demonstration</small>
    </div>
    <main className="auth-content">
      <div className="auth-card">
        <div className="auth-mobile-brand"><Brand/></div>
        <span className="badge status-pending"><span/> Demo environment</span>
        <h2>{register ? 'Create your account' : 'Welcome to Tiba Oncology'}</h2>
        <p className="auth-intro">{register ? 'Use fictional details when you register.' : 'Sign in to your care workspace.'}</p>
        {!register && error && <ErrorLine text={error}/>}
        {register ? <Form key="register" onSubmit={createAccount}>{busy => <>
          <Field label="Account type"><Select disabled={busy} value={role} onChange={event => {
            setFiles([]); setError(''); setRole(event.target.value as typeof role)
          }}><option value="patient">Patient</option><option value="doctor">Oncologist</option></Select></Field>
          <Field label="Full name"><input name="name" autoComplete="name" required minLength={2} maxLength={100}/></Field>
          <Field label="Email address"><input name="email" type="email" autoComplete="email" required maxLength={160}/></Field>
          <Field label="Password" hint="Use at least 10 characters."><input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}/></Field>
          {role === 'patient' ? <PatientFields/> : <DoctorFields/>}
          <ProfileFiles files={files} onChange={setFiles} busy={busy} error={fileError} required={role === 'doctor'}
            label={role === 'doctor' ? 'Professional credentials' : 'Medical documents and photos (optional)'}
            hint={role === 'doctor' ? 'Upload proof of registration and qualifications. An administrator must record simulated Ministry of Health confirmation before you can access clinical tools.' : 'Files will appear in Medical records.'}/>
          <CheckLabel name="privacy">I agree to store my fictional profile, documents and activity in this demo database. {role === 'patient' ? 'I can manage chart sharing in the portal.' : 'Administrators can review my credentials.'}</CheckLabel>
          {error && <ErrorLine text={error}/>}
          <Button type="submit" disabled={busy || !!fileError}>{busy ? 'Creating account…' : role === 'doctor' ? 'Create account and submit for review' : 'Create account'}</Button>
        </>}</Form> : <Form key="login" onSubmit={data => authenticate('/auth/login', { email: formText(data,'email'), password: formText(data,'password') })}>{busy => <>
          <Field label="Email address"><input name="email" type="email" autoComplete="username" placeholder="you@example.com" required maxLength={160}/></Field>
          <Field label="Password"><input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required maxLength={128}/></Field>
          <Button type="submit" disabled={busy || pending}><LockKeyhole size={16}/>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </>}</Form>}
        {session.registrationOpen && <div className="auth-switch">{register ? 'Already have an account?' : 'New to Tiba Oncology?'} <button className="text-button" disabled={pending} onClick={toggle}>{register ? 'Sign in' : 'Create an account'}</button></div>}
        {!register && session.demoEnabled && <div className="demo-login">
          <p>Explore with a fictional account</p>
          <div>{([demoAccounts.patient,demoAccounts.doctor,demoAccounts.admin]).map(account =>
            <Button key={account.email} kind="secondary" disabled={pending} onClick={() => void authenticate('/auth/login', account)}>{account.label}</Button>)}</div>
        </div>}
      </div>
    </main>
  </div>
}

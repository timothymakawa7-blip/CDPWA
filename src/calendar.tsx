import { useState } from 'react'
import { CalendarDays } from './icons.tsx'
import { Button, Empty, Panel, dateLabel, today } from './ui.tsx'

type CalendarEntry = { id: number; date: string; title: string; detail?: string }
const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export const calendarDate = (time: number) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(time)

export function CalendarView({ entries, title }: { entries: CalendarEntry[]; title: string }) {
  const current = today()
  const nearest = entries.map(item => item.date).filter(date => date >= current).sort()[0] ?? current
  const [chosen, setChosen] = useState(nearest)
  const [month, setMonth] = useState(nearest.slice(0,7))
  const first = new Date(month + '-01T12:00:00Z')
  const offset = (first.getUTCDay() + 6) % 7
  const year = first.getUTCFullYear(), index = first.getUTCMonth()
  const days = new Date(Date.UTC(year,index + 1,0)).getUTCDate()
  const entriesOn = (date: string) => entries.filter(item => item.date === date)
  const selected = entriesOn(chosen)
  const titleMonth = dateLabel(first.getTime(), { month: 'long', year: 'numeric' })

  function moveMonth(amount: number) {
    const next = new Date(Date.UTC(year,index + amount,1)).toISOString().slice(0,7)
    setMonth(next)
    setChosen(entries.filter(item => item.date.startsWith(next)).map(item => item.date).sort()[0] || next + '-01')
  }

  return <Panel title={title} action={<div className="actions calendar-controls">
    <Button kind="quiet" onClick={() => moveMonth(-1)}>Previous</Button>
    <Button kind="quiet" onClick={() => { setMonth(current.slice(0,7)); setChosen(current) }}>Today</Button>
    <Button kind="quiet" onClick={() => moveMonth(1)}>Next</Button>
  </div>}>
    <div className="calendar-body">
      <h3>{titleMonth}</h3>
      <div className="calendar-grid">
        {weekdays.map(day => <span className="weekday" key={day}>{day}</span>)}
        {Array.from({ length: offset }, (_, i) => <span aria-hidden="true" key={'empty-' + i}/>)}
        {Array.from({ length: days }, (_, i) => {
          const number = i + 1
          const date = month + '-' + String(number).padStart(2,'0')
          const count = entriesOn(date).length
          return <button type="button" aria-label={dateLabel(date) + (count ? ', entries: ' + count : '')} aria-pressed={chosen === date}
            aria-current={date === current ? 'date' : undefined} className={(chosen === date ? 'selected' : '') + (count ? ' has-entry' : '')}
            key={date} onClick={() => setChosen(date)}>{number}{count > 0 && <span aria-hidden="true"/>}</button>
        })}
      </div>
      <div className="calendar-selection"><h3>{dateLabel(chosen, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        {selected.length ? <div className="simple-list">{selected.map(item => <div className="simple-row" key={item.id}>
          <span className="icon-box green"><CalendarDays size={19}/></span><div className="row-main"><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</div>
        </div>)}</div> : <Empty title="No entries on this date" icon={<CalendarDays size={20}/>}/>}
      </div>
    </div>
  </Panel>
}

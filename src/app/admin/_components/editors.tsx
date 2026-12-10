'use client'

import { LINK_KEYS, monogramFor, type LinkKey, type PortfolioContent, type TimelineEntry } from '@/lib/portfolio/schema'
import { AddButton, AreaField, ItemCard, ListField, MonthField, SelectField, TextField, listOps } from './fields'

type Setter<K extends keyof PortfolioContent> = (value: PortfolioContent[K]) => void

const LINK_LABELS: Record<LinkKey, string> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  x: 'X (Twitter)',
  leetcode: 'LeetCode',
  kaggle: 'Kaggle',
  dockerhub: 'Docker Hub',
}

const newId = () => `new-${Math.random().toString(36).slice(2, 8)}`

export function ProfileEditor({ value: p, onChange }: { value: PortfolioContent['profile']; onChange: Setter<'profile'> }) {
  const set = (patch: Partial<typeof p>) => onChange({ ...p, ...patch })
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" value={p.name} onChange={(name) => set({ name })} />
        <TextField label="Role" value={p.role} onChange={(role) => set({ role })} placeholder="Software Engineer" />
        <AreaField
          className="sm:col-span-2"
          label="Headline"
          hint={`${p.headline.length}/220`}
          rows={2}
          value={p.headline}
          onChange={(headline) => set({ headline })}
        />
        <TextField className="sm:col-span-2" label="Focus" value={p.focus} onChange={(focus) => set({ focus })} />
        <TextField label="Location" value={p.location} onChange={(location) => set({ location })} />
        <TextField
          label="CGPA"
          hint="out of 10"
          inputMode="decimal"
          value={p.cgpa === null ? '' : String(p.cgpa)}
          onChange={(v) => {
            const n = Number.parseFloat(v)
            set({ cgpa: v.trim() === '' || !Number.isFinite(n) ? null : n })
          }}
        />
        <TextField label="Email" type="email" value={p.email} onChange={(email) => set({ email })} />
        <TextField label="Phone" type="tel" value={p.phone} onChange={(phone) => set({ phone })} />
        <AreaField
          className="sm:col-span-2"
          label="Availability"
          rows={2}
          value={p.availability}
          onChange={(availability) => set({ availability })}
        />
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Links</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {LINK_KEYS.map((key) => (
            <TextField
              key={key}
              label={LINK_LABELS[key]}
              type="url"
              placeholder="https://"
              value={p.links[key]}
              onChange={(v) => set({ links: { ...p.links, [key]: v } })}
            />
          ))}
        </div>
      </fieldset>

      <p className="text-[13px] text-muted-foreground">
        Downloadable résumé: <code className="font-mono text-foreground">{p.resume || '(none)'}</code>. Publishing with an
        uploaded PDF replaces this file.
      </p>
    </div>
  )
}

export function AboutEditor({ value, onChange }: { value: string[]; onChange: Setter<'about'> }) {
  const ops = listOps(value, onChange)
  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {value.map((paragraph, i) => (
          <ItemCard key={i} title={`Paragraph ${i + 1}`} index={i} count={value.length} onMove={(to) => ops.move(i, to)} onRemove={() => ops.remove(i)}>
            <AreaField
              className="sm:col-span-2"
              label="Text"
              hint={`${paragraph.split(/\s+/).filter(Boolean).length} words`}
              rows={4}
              value={paragraph}
              onChange={(v) => onChange(value.map((p, j) => (j === i ? v : p)))}
            />
          </ItemCard>
        ))}
      </ol>
      <AddButton onClick={() => ops.add('')}>Add paragraph</AddButton>
    </div>
  )
}

const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance']
const WORK_MODES = ['On-site', 'Remote', 'Hybrid']
const STUDY_TYPES = ['Undergraduate degree', 'Postgraduate degree', 'Diploma', 'Higher secondary', 'Secondary']

export function TimelineEditor({
  kind,
  value,
  onChange,
}: {
  kind: 'experience' | 'education'
  value: TimelineEntry[]
  onChange: (v: TimelineEntry[]) => void
}) {
  const ops = listOps(value, onChange)
  const work = kind === 'experience'
  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {value.map((e, i) => (
          <ItemCard
            key={e.id}
            title={[e.title, e.org].filter(Boolean).join(' · ') || 'New entry'}
            index={i}
            count={value.length}
            onMove={(to) => ops.move(i, to)}
            onRemove={() => ops.remove(i)}
          >
            <TextField label={work ? 'Job title' : 'Degree'} value={e.title} onChange={(title) => ops.update(i, { title })} />
            {work ? (
              <TextField label="Organisation" value={e.org} onChange={(org) => ops.update(i, { org })} />
            ) : (
              <TextField label="Short form" placeholder="B.Tech, Computer Science" value={e.short ?? ''} onChange={(short) => ops.update(i, { short })} />
            )}
            {!work && <TextField label="Institution" value={e.org} onChange={(org) => ops.update(i, { org })} />}
            <TextField label="Place" value={e.place} onChange={(place) => ops.update(i, { place })} />
            <MonthField label="Start" value={e.start} onChange={(start) => ops.update(i, { start: start ?? '' })} />
            <MonthField
              label="End"
              allowCurrent
              currentLabel={work ? 'Current role' : 'Ongoing'}
              value={e.end}
              onChange={(end) => ops.update(i, { end })}
            />
            <SelectField
              label="Type"
              options={work ? EMPLOYMENT_TYPES : STUDY_TYPES}
              value={e.type}
              onChange={(type) => ops.update(i, { type })}
            />
            {work ? (
              <SelectField label="Work mode" options={WORK_MODES} value={e.mode ?? ''} onChange={(mode) => ops.update(i, { mode: mode || null })} />
            ) : (
              <TextField
                label="Monogram"
                hint="2 letters"
                placeholder={monogramFor(e.org)}
                value={e.monogram}
                onChange={(monogram) => ops.update(i, { monogram: monogram.toUpperCase().slice(0, 3) })}
              />
            )}
            <AreaField className="sm:col-span-2" label="Description" value={e.description} onChange={(description) => ops.update(i, { description })} />
            <ListField className="sm:col-span-2" label="Skills" value={e.skills} onChange={(skills) => ops.update(i, { skills })} />
            {work && (
              <TextField
                label="Monogram"
                hint="2 letters"
                placeholder={monogramFor(e.org)}
                value={e.monogram}
                onChange={(monogram) => ops.update(i, { monogram: monogram.toUpperCase().slice(0, 3) })}
              />
            )}
          </ItemCard>
        ))}
      </ol>
      <AddButton
        onClick={() =>
          ops.add({
            id: newId(),
            start: '',
            end: null,
            title: '',
            org: '',
            monogram: '',
            type: work ? 'Full-time' : 'Undergraduate degree',
            mode: work ? 'On-site' : null,
            place: '',
            description: '',
            skills: [],
          })
        }
      >
        {work ? 'Add a role' : 'Add a qualification'}
      </AddButton>
    </div>
  )
}

export function SkillsEditor({ value, onChange }: { value: PortfolioContent['skillCategories']; onChange: Setter<'skillCategories'> }) {
  const ops = listOps(value, onChange)
  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {value.map((cat, i) => (
          <ItemCard key={cat.id} title={cat.title || 'New category'} index={i} count={value.length} onMove={(to) => ops.move(i, to)} onRemove={() => ops.remove(i)}>
            <TextField className="sm:col-span-2" label="Category" value={cat.title} onChange={(title) => ops.update(i, { title })} />
            <ListField className="sm:col-span-2" label={`Skills (${cat.skills.length})`} value={cat.skills} onChange={(skills) => ops.update(i, { skills })} />
          </ItemCard>
        ))}
      </ol>
      <AddButton onClick={() => ops.add({ id: newId(), title: '', skills: [] })}>Add category</AddButton>
    </div>
  )
}

export function CertificationsEditor({ value, onChange }: { value: PortfolioContent['certifications']; onChange: Setter<'certifications'> }) {
  const ops = listOps(value, onChange)
  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {value.map((cert, i) => (
          <ItemCard key={i} title={cert.title || 'New certification'} index={i} count={value.length} onMove={(to) => ops.move(i, to)} onRemove={() => ops.remove(i)}>
            <TextField className="sm:col-span-2" label="Certification" value={cert.title} onChange={(title) => ops.update(i, { title })} />
            <TextField label="Issued by" value={cert.issuer} onChange={(issuer) => ops.update(i, { issuer })} />
            <TextField label="Year" inputMode="numeric" value={cert.date} onChange={(date) => ops.update(i, { date })} />
          </ItemCard>
        ))}
      </ol>
      <AddButton onClick={() => ops.add({ title: '', issuer: '', date: String(new Date().getFullYear()) })}>Add certification</AddButton>
    </div>
  )
}

export function ServicesEditor({ value, onChange }: { value: PortfolioContent['services']; onChange: Setter<'services'> }) {
  const ops = listOps(value, onChange)
  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {value.map((s, i) => (
          <ItemCard key={s.id} title={s.title || 'New practice area'} index={i} count={value.length} onMove={(to) => ops.move(i, to)} onRemove={() => ops.remove(i)}>
            <TextField className="sm:col-span-2" label="Title" value={s.title} onChange={(title) => ops.update(i, { title })} />
            <AreaField className="sm:col-span-2" label="Description" rows={2} value={s.desc} onChange={(desc) => ops.update(i, { desc })} />
          </ItemCard>
        ))}
      </ol>
      <AddButton onClick={() => ops.add({ id: newId(), title: '', desc: '' })}>Add practice area</AddButton>
    </div>
  )
}
